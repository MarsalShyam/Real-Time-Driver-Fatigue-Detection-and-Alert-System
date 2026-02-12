import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertFatigueEventSchema, insertDetectionSessionSchema } from "@shared/schema";
import { textToSpeech } from "./replit_integrations/audio/client";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  app.get("/api/fatigue-events", async (req, res) => {
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 100;
    const offset = req.query.offset ? parseInt(req.query.offset as string) : 0;
    const events = await storage.getFatigueEvents(limit, offset);
    res.json(events);
  });

  app.post("/api/fatigue-events", async (req, res) => {
    const parsed = insertFatigueEventSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.message });
    }
    const event = await storage.createFatigueEvent(parsed.data);
    res.status(201).json(event);
  });

  app.get("/api/fatigue-events/stats", async (_req, res) => {
    const stats = await storage.getFatigueEventStats();
    res.json(stats);
  });

  app.get("/api/sessions", async (_req, res) => {
    const sessions = await storage.getSessions();
    res.json(sessions);
  });

  app.post("/api/sessions", async (req, res) => {
    const parsed = insertDetectionSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.message });
    }
    const session = await storage.createSession(parsed.data);
    res.status(201).json(session);
  });

  app.put("/api/sessions/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const parsed = insertDetectionSessionSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ message: parsed.error.message });
    }
    const session = await storage.updateSession(id, parsed.data);
    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }
    res.json(session);
  });

  app.get("/api/sessions/:id", async (req, res) => {
    const id = parseInt(req.params.id);
    const session = await storage.getSession(id);
    if (!session) {
      return res.status(404).json({ message: "Session not found" });
    }
    res.json(session);
  });

  app.post("/api/alerts/voice", async (req, res) => {
    try {
      const { message } = req.body;
      if (!message) {
        return res.status(400).json({ message: "Message is required" });
      }

      const audioBuffer = await textToSpeech(message, "alloy", "mp3");
      const audioBase64 = audioBuffer.toString("base64");
      res.json({ audioBase64 });
    } catch (error: any) {
      console.error("Voice alert error:", error);
      res.status(500).json({ message: error.message || "Failed to generate voice alert" });
    }
  });

  return httpServer;
}
