/**
 * Reads the reply of the MCCIA events API (the Development Team's) and turns each event into the few facts a program
 * needs. Pure functions, no network: the sync in src/mock/eventSync.ts does the fetching.
 *
 * THE REAL REPLY (seen on 14 December 2026, GET https://mcciapune.com/events/api/feedback/events/) is
 *   { "success": true, "events": [ { "event_id": 3139, "event_name": "…", "start_time": "2027-03-20T11:00:00+05:30",
 *                                    "end_time": "2027-03-20T17:00:00+05:30" }, … ] }
 * with all the events since 2018 in one go (no paging) and no venue, mode or status. Besides that exact shape this
 * accepts the usual ones:
 *   - a list:                      [ {...}, {...} ]
 *   - a list in a wrapper:         { "events": [...] } or { "results": [...] } or { "data": [...] } or { "items": [...] }
 *   - one page of many (Django):   { "count": 40, "next": "https://…?page=2", "results": [...] }
 * and, for every event, these field names (the first one found is used). Change the FIELDS table below to match the
 * real names once they are known: nothing else needs to change.
 */

export type DeliveryMode = "in_person" | "online";

export interface MappedEvent {
  /** The MCCIA event id (digits). It becomes the program's external id and the event id of the emailed links. */
  event_id: string;
  title: string;
  /** YYYY-MM-DD (Asia/Kolkata) */
  start_date: string;
  end_date: string;
  venue: string | null;
  delivery_mode: DeliveryMode;
  cancelled: boolean;
}

export interface MapResult {
  events: MappedEvent[];
  /** Plain-language notes about events that could not be used (at most MAX_PROBLEMS) */
  problems: string[];
  skipped: number;
  /** The address of the next page, when the reply is one page of many */
  next: string | null;
}

/** The field names tried for each fact, in order. */
export const FIELDS = {
  id: ["event_id", "id", "pk", "eventId", "event_no"],
  title: ["title", "name", "event_name", "event_title"],
  start: [
    "start_date",
    "start_time",
    "from_date",
    "start",
    "event_date",
    "date",
    "start_datetime",
    "starts_at",
    "event_start_date",
  ],
  end: ["end_date", "end_time", "to_date", "end", "end_datetime", "ends_at", "event_end_date"],
  venue: ["venue", "location", "place", "address", "event_venue"],
  mode: ["delivery_mode", "mode", "event_mode", "event_type", "type", "format"],
  online: ["is_online", "online"],
  status: ["status", "event_status"],
  cancelled: ["is_cancelled", "cancelled"],
} as const;

export const MAX_PROBLEMS = 10;
const LIST_KEYS = ["events", "results", "data", "items", "event_list", "list"];
const IST_MS = 5.5 * 3600_000;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);

/** The first of `keys` that has a usable value (a non-empty string, a finite number, a boolean or an object). */
function pick(o: Obj, keys: readonly string[]): unknown {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === "string" && v.trim()) return v.trim();
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "boolean") return v;
    if (isObj(v)) return v;
  }
  return undefined;
}

/** The list of events inside a reply, looking one level deep (for example { "data": { "events": [...] } }). */
function listOf(payload: unknown): unknown[] | null {
  if (Array.isArray(payload)) return payload;
  if (!isObj(payload)) return null;
  for (const k of LIST_KEYS) {
    const v = payload[k];
    if (Array.isArray(v)) return v;
  }
  for (const k of LIST_KEYS) {
    const v = payload[k];
    if (isObj(v)) {
      const inner = listOf(v);
      if (inner) return inner;
    }
  }
  return null;
}

function nextOf(payload: unknown): string | null {
  if (!isObj(payload)) return null;
  const n = payload.next ?? (isObj(payload.links) ? payload.links.next : undefined);
  return typeof n === "string" && n.trim() ? n.trim() : null;
}

function realDate(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d));
  if (t.getUTCFullYear() !== y || t.getUTCMonth() !== m - 1 || t.getUTCDate() !== d) return null;
  return t.toISOString().slice(0, 10);
}

/** A date as YYYY-MM-DD. Date-only text is taken as written; a time with a time zone is turned into the date in India. */
export function toDate(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) return realDate(+m[1]!, +m[2]!, +m[3]!);
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s); // day first, as written in India
  if (m) return realDate(+m[3]!, +m[2]!, +m[1]!);
  m = /^(\d{4})-(\d{2})-(\d{2})[T ](.*)$/.exec(s);
  if (m) {
    if (/(Z|[+-]\d{2}:?\d{2})$/i.test(m[4]!)) {
      const t = Date.parse(s.replace(" ", "T"));
      return Number.isNaN(t) ? null : new Date(t + IST_MS).toISOString().slice(0, 10);
    }
    return realDate(+m[1]!, +m[2]!, +m[3]!); // no time zone: the date as written
  }
  return null;
}

const text = (v: unknown, max: number) =>
  typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim().slice(0, max) : "";

function venueOf(v: unknown): string | null {
  if (isObj(v)) return text(pick(v, ["name", "title", "venue", "address"]), 200) || null;
  return text(v, 200) || null;
}

function deliveryOf(e: Obj): DeliveryMode {
  const flag = pick(e, FIELDS.online);
  if (flag === true) return "online";
  const mode = pick(e, FIELDS.mode);
  return typeof mode === "string" && /online|virtual|webinar|zoom|teams|remote/i.test(mode) ? "online" : "in_person";
}

function cancelledOf(e: Obj): boolean {
  if (pick(e, FIELDS.cancelled) === true) return true;
  const status = pick(e, FIELDS.status);
  return typeof status === "string" && /cancel/i.test(status);
}

/** Turn a whole reply into events. Events that cannot be used are counted and explained, never guessed. */
export function mapEvents(payload: unknown): MapResult {
  const list = listOf(payload);
  const out: MapResult = { events: [], problems: [], skipped: 0, next: nextOf(payload) };
  if (!list) {
    out.problems.push("The reply has no list of events (expected a list, or events / results / data / items).");
    return out;
  }
  const seen = new Set<string>();
  const skip = (n: number, why: string) => {
    out.skipped += 1;
    if (out.problems.length < MAX_PROBLEMS) out.problems.push(`Event ${n}: ${why}`);
  };
  list.forEach((raw, i) => {
    const n = i + 1;
    if (!isObj(raw)) return skip(n, "not an event record.");
    const idRaw = pick(raw, FIELDS.id);
    const id = typeof idRaw === "number" || typeof idRaw === "string" ? String(idRaw).trim() : "";
    if (!/^\d{1,12}$/.test(id) || Number(id) < 1) return skip(n, `the event id "${id}" is not a number.`);
    const title = text(pick(raw, FIELDS.title), 200);
    if (!title) return skip(n, `event ${id} has no title.`);
    const start = toDate(pick(raw, FIELDS.start));
    if (!start) return skip(n, `event ${id} has no start date it can read.`);
    const endRaw = pick(raw, FIELDS.end);
    const end = toDate(endRaw) ?? start;
    if (seen.has(id)) return skip(n, `event ${id} appears twice (the first one is used).`);
    seen.add(id);
    out.events.push({
      event_id: String(Number(id)),
      title,
      start_date: start,
      end_date: end < start ? start : end,
      venue: venueOf(pick(raw, FIELDS.venue)),
      delivery_mode: deliveryOf(raw),
      cancelled: cancelledOf(raw),
    });
  });
  return out;
}
