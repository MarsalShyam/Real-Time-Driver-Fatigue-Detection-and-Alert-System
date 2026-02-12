import {
  type FatigueEvent,
  type InsertFatigueEvent,
  type DetectionSession,
  type InsertDetectionSession,
  fatigueEvents,
  detectionSessions,
} from "@shared/schema";
import { db } from "./db";
import { eq, desc, sql, count } from "drizzle-orm";

export interface IStorage {
  getFatigueEvents(limit?: number, offset?: number): Promise<FatigueEvent[]>;
  createFatigueEvent(event: InsertFatigueEvent): Promise<FatigueEvent>;
  getFatigueEventStats(): Promise<{
    totalEvents: number;
    totalAlerts: number;
    avgEar: number | null;
    recentEvents: FatigueEvent[];
  }>;
  getSessions(): Promise<DetectionSession[]>;
  getSession(id: number): Promise<DetectionSession | undefined>;
  createSession(session: InsertDetectionSession): Promise<DetectionSession>;
  updateSession(id: number, data: Partial<InsertDetectionSession>): Promise<DetectionSession | undefined>;
}

export class DatabaseStorage implements IStorage {
  async getFatigueEvents(limit = 100, offset = 0): Promise<FatigueEvent[]> {
    return db
      .select()
      .from(fatigueEvents)
      .orderBy(desc(fatigueEvents.createdAt))
      .limit(limit)
      .offset(offset);
  }

  async createFatigueEvent(event: InsertFatigueEvent): Promise<FatigueEvent> {
    const [created] = await db.insert(fatigueEvents).values(event).returning();
    return created;
  }

  async getFatigueEventStats() {
    const [stats] = await db
      .select({
        totalEvents: count(),
        totalAlerts: sql<number>`count(*) filter (where ${fatigueEvents.fatigueDetected} = true)`,
        avgEar: sql<number | null>`avg(${fatigueEvents.earValue})`,
      })
      .from(fatigueEvents);

    const recentEvents = await db
      .select()
      .from(fatigueEvents)
      .orderBy(desc(fatigueEvents.createdAt))
      .limit(10);

    return {
      totalEvents: Number(stats.totalEvents),
      totalAlerts: Number(stats.totalAlerts),
      avgEar: stats.avgEar ? Number(stats.avgEar) : null,
      recentEvents,
    };
  }

  async getSessions(): Promise<DetectionSession[]> {
    return db
      .select()
      .from(detectionSessions)
      .orderBy(desc(detectionSessions.startedAt));
  }

  async getSession(id: number): Promise<DetectionSession | undefined> {
    const [session] = await db
      .select()
      .from(detectionSessions)
      .where(eq(detectionSessions.id, id));
    return session;
  }

  async createSession(session: InsertDetectionSession): Promise<DetectionSession> {
    const [created] = await db.insert(detectionSessions).values(session).returning();
    return created;
  }

  async updateSession(id: number, data: Partial<InsertDetectionSession>): Promise<DetectionSession | undefined> {
    const [updated] = await db
      .update(detectionSessions)
      .set(data)
      .where(eq(detectionSessions.id, id))
      .returning();
    return updated;
  }
}

export const storage = new DatabaseStorage();
