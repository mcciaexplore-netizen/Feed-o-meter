/**
 * Events that come from the MCCIA website (the Development Team's events API) and become programs here.
 * See docs/EVENTS-SYNC.md.
 */
import { z } from "zod";
import { DateTime, named } from "./common";

export const EventSyncSource = named(
  "EventSyncSource",
  z.enum(["events_api", "sample"]),
  "events_api = the real MCCIA events system (EVENTS_API_URL). sample = a few made-up events for local testing, used only when no address is set.",
);

export const EventSyncResult = named(
  "EventSyncResult",
  z.object({
    at: DateTime,
    ok: z.boolean(),
    source: EventSyncSource,
    trigger: z.enum(["button", "automatic"]),
    by: z.string().nullable().meta({ description: "Name of the person who pressed Sync. Null for an automatic sync." }),
    fetched: z.number().int().meta({ description: "Events received" }),
    created: z.number().int().meta({ description: "New programs made" }),
    updated: z.number().int().meta({ description: "Existing programs whose details changed" }),
    unchanged: z.number().int(),
    older: z.number().int().meta({
      description:
        "Events that were already over for longer than EVENTS_PAST_DAYS (default 90 days) and were left out. 0 when none.",
    }),
    skipped: z.number().int().meta({ description: "Events that could not be used (no id, no title or no date)" }),
    problems: z.array(z.string()).meta({ description: "Plain-language notes about skipped events (at most 10)" }),
    error: z.string().nullable().meta({ description: "Why the sync failed. Null when ok." }),
  }),
);
export type EventSyncResult = z.infer<typeof EventSyncResult>;

export const EventSyncStatus = named(
  "EventSyncStatus",
  z.object({
    configured: z.boolean().meta({ description: "False when there is no events address and no sample events" }),
    source: EventSyncSource.nullable(),
    auto_minutes: z
      .number()
      .int()
      .nullable()
      .meta({ description: "Minutes between automatic syncs. Null = no automatic sync." }),
    last: EventSyncResult.nullable().meta({ description: "The latest attempt, successful or not" }),
  }),
);
export type EventSyncStatus = z.infer<typeof EventSyncStatus>;
