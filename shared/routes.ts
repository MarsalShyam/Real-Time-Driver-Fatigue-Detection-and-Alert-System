import { z } from "zod";
import { insertFatigueEventSchema, insertDetectionSessionSchema } from "./schema";

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

export const api = {
  fatigueEvents: {
    list: {
      method: "GET" as const,
      path: "/api/fatigue-events" as const,
      input: z.object({
        limit: z.string().optional(),
        offset: z.string().optional(),
      }).optional(),
      responses: {
        200: z.array(z.any()),
      },
    },
    create: {
      method: "POST" as const,
      path: "/api/fatigue-events" as const,
      input: insertFatigueEventSchema,
      responses: {
        201: z.any(),
        400: errorSchemas.validation,
      },
    },
    stats: {
      method: "GET" as const,
      path: "/api/fatigue-events/stats" as const,
      responses: {
        200: z.object({
          totalEvents: z.number(),
          totalAlerts: z.number(),
          avgEar: z.number().nullable(),
          recentEvents: z.array(z.any()),
        }),
      },
    },
  },
  sessions: {
    list: {
      method: "GET" as const,
      path: "/api/sessions" as const,
      responses: {
        200: z.array(z.any()),
      },
    },
    create: {
      method: "POST" as const,
      path: "/api/sessions" as const,
      input: insertDetectionSessionSchema,
      responses: {
        201: z.any(),
        400: errorSchemas.validation,
      },
    },
    update: {
      method: "PUT" as const,
      path: "/api/sessions/:id" as const,
      input: insertDetectionSessionSchema.partial(),
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
    get: {
      method: "GET" as const,
      path: "/api/sessions/:id" as const,
      responses: {
        200: z.any(),
        404: errorSchemas.notFound,
      },
    },
  },
  alerts: {
    voice: {
      method: "POST" as const,
      path: "/api/alerts/voice" as const,
      input: z.object({
        message: z.string(),
      }),
      responses: {
        200: z.object({
          audioBase64: z.string(),
        }),
        500: errorSchemas.internal,
      },
    },
  },
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}

export type FatigueEventInput = z.infer<typeof api.fatigueEvents.create.input>;
export type VoiceAlertInput = z.infer<typeof api.alerts.voice.input>;
export type StatsResponse = z.infer<typeof api.fatigueEvents.stats.responses[200]>;
