import { sql } from "drizzle-orm";
import { pgTable, text, varchar, serial, real, boolean, timestamp, integer } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const fatigueEvents = pgTable("fatigue_events", {
  id: serial("id").primaryKey(),
  earValue: real("ear_value").notNull(),
  fatigueDetected: boolean("fatigue_detected").notNull(),
  driverName: text("driver_name").notNull().default("Driver"),
  latitude: real("latitude"),
  longitude: real("longitude"),
  createdAt: timestamp("created_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const detectionSessions = pgTable("detection_sessions", {
  id: serial("id").primaryKey(),
  driverName: text("driver_name").notNull().default("Driver"),
  totalAlerts: integer("total_alerts").notNull().default(0),
  avgEar: real("avg_ear"),
  startedAt: timestamp("started_at").default(sql`CURRENT_TIMESTAMP`).notNull(),
  endedAt: timestamp("ended_at"),
});

export const insertFatigueEventSchema = createInsertSchema(fatigueEvents).omit({ id: true, createdAt: true });
export const insertDetectionSessionSchema = createInsertSchema(detectionSessions).omit({ id: true, startedAt: true });

export type FatigueEvent = typeof fatigueEvents.$inferSelect;
export type InsertFatigueEvent = z.infer<typeof insertFatigueEventSchema>;
export type DetectionSession = typeof detectionSessions.$inferSelect;
export type InsertDetectionSession = z.infer<typeof insertDetectionSessionSchema>;

export type CreateFatigueEventRequest = InsertFatigueEvent;
export type FatigueEventResponse = FatigueEvent;

export type CreateSessionRequest = InsertDetectionSession;
export type UpdateSessionRequest = Partial<InsertDetectionSession>;
export type SessionResponse = DetectionSession;

export { conversations, messages } from "./models/chat";
export type { Conversation, Message, InsertConversation, InsertMessage } from "./models/chat";
