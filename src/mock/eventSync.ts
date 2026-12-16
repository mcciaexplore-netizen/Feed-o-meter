/**
 * Programs from the MCCIA website. The Development Team's events API lists the events that were filled in on the live
 * website; this turns each one into a program (matched by the event id, which is the program's external id), so nobody
 * types them again. See docs/EVENTS-SYNC.md.
 *
 * - EVENTS_API_URL      the address of the events list (https only). Empty = no real events system yet.
 * - EVENTS_API_KEY      optional secret sent as X-App-Key, if the Development Team asks for one.
 * - EVENTS_SYNC_MINUTES minutes between automatic syncs while the app runs (default 30, 0 = only when Sync is pressed).
 * - EVENTS_PAST_DAYS    events that ended more than this many days ago are left out (default 90). The website lists
 *                       every event since 2018, and old ones would only fill the Programs list.
 * Without an address, local testing uses a few made-up sample events so the button can be tried; a real installation
 * says plainly that the address is missing.
 *
 * What a sync changes: the title, dates, venue and delivery of a program with that event id, and its status (from the
 * dates). Trainers, participants, sessions and anything typed by hand elsewhere are never touched. Programs that are
 * not in the events list are left alone (nothing is ever deleted by a sync).
 */
import { mapEvents, type MappedEvent } from "@/lib/events/mapEvent";
import type { EventSyncResult, EventSyncStatus } from "@/lib/schemas";
import { isSecureBase } from "@/lib/secureUrl";
import type { MockDb, ProgramRow } from "./db";
import { MockError } from "./http";
import { isProduction } from "./mode";
import { audit, nowIso, uuid } from "./util";

const TIMEOUT_MS = 15_000;
const MAX_PAGES = 20;
const MAX_EVENTS = 5000;
const RETRY_AFTER_FAILURE_MS = 5 * 60_000;
export const SYNC_ACTION = "events.sync";

interface Holder {
  last: EventSyncResult | null;
  running: boolean;
  nextAutoAt: number;
}
const g = globalThis as unknown as { __mcciaEventSync?: Holder };
const holder: Holder = (g.__mcciaEventSync ??= { last: null, running: false, nextAutoAt: 0 });

const eventsUrl = () => (process.env.EVENTS_API_URL ?? "").trim();
const sampleAllowed = () => process.env.NEXT_PUBLIC_USE_MOCK === "true" && !isProduction();

export function syncSource(): EventSyncResult["source"] | null {
  return eventsUrl() ? "events_api" : sampleAllowed() ? "sample" : null;
}

/** Minutes between automatic syncs, or null when they are off (no real address, or EVENTS_SYNC_MINUTES=0). */
export function autoMinutes(): number | null {
  if (!eventsUrl()) return null;
  const raw = process.env.EVENTS_SYNC_MINUTES;
  const n = raw === undefined || raw.trim() === "" ? 30 : Math.floor(Number(raw));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, 1440) : null;
}

/** How many days back an event that is over is still brought in. Default 90; 0 = only events not yet over. */
export function pastDays(): number {
  const raw = (process.env.EVENTS_PAST_DAYS ?? "").trim();
  const n = raw === "" ? 90 : Math.floor(Number(raw));
  return Number.isFinite(n) && n >= 0 ? Math.min(n, 36500) : 90;
}

// ---------- today in India, and a program's status from its dates ----------

const istToday = (now = Date.now()) => new Date(now + 5.5 * 3600_000).toISOString().slice(0, 10);

export function statusFromDates(start: string, end: string, today = istToday()): ProgramRow["status"] {
  if (end < today) return "completed";
  if (start > today) return "scheduled";
  return "ongoing";
}

// ---------- made-up events for local testing ----------

const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

export function sampleEvents(today = istToday()): MappedEvent[] {
  return [
    {
      id: "3172",
      title: "Effective Communication for Managers",
      from: -1,
      to: 1,
      venue: "MCCIA Trade Tower, Pune",
      online: false,
    },
    { id: "3180", title: "Team Leadership Workshop", from: 9, to: 10, venue: null, online: true },
    {
      id: "3188",
      title: "Export Documentation Basics",
      from: 32,
      to: 33,
      venue: "MCCIA Trade Tower, Pune",
      online: false,
    },
    {
      id: "3101",
      title: "Negotiation Skills for Sales Teams",
      from: -21,
      to: -20,
      venue: "MCCIA Trade Tower, Pune",
      online: false,
    },
  ].map((e) => ({
    event_id: e.id,
    title: e.title,
    start_date: addDays(today, e.from),
    end_date: addDays(today, e.to),
    venue: e.venue,
    delivery_mode: e.online ? ("online" as const) : ("in_person" as const),
    cancelled: false,
  }));
}

// ---------- fetching ----------

const failed = (message: string) => new MockError("EVENTS_API_FAILED", message);

function why(err: unknown): string {
  if (!(err instanceof Error)) return "unknown error";
  const code = (err as { cause?: { code?: unknown } }).cause?.code;
  return err.name === "TimeoutError"
    ? "no answer within 15 seconds"
    : `${err.message}${typeof code === "string" ? ` (${code})` : ""}`;
}

/** The sentence the events system sent with a refusal, e.g. {"success": false, "message": "Unable to fetch events."}. */
function theirMessage(json: unknown): string | null {
  if (typeof json !== "object" || json === null || Array.isArray(json)) return null;
  const o = json as Record<string, unknown>;
  const m = [o.message, o.error, o.detail].find((v) => typeof v === "string" && v.trim());
  return typeof m === "string"
    ? m
        .replace(/[\u0000-\u001f]/g, " ")
        .trim()
        .slice(0, 200)
    : null;
}

function parseJson(body: string): unknown {
  try {
    return JSON.parse(body);
  } catch {
    return undefined;
  }
}

interface Fetched {
  events: MappedEvent[];
  problems: string[];
  skipped: number;
}

async function fetchAll(url: string, doFetch: typeof fetch): Promise<Fetched> {
  if (!isSecureBase(url)) throw failed("The events address must start with https://.");
  const key = (process.env.EVENTS_API_KEY ?? "").trim();
  const headers: Record<string, string> = { Accept: "application/json", ...(key ? { "X-App-Key": key } : {}) };
  const out: Fetched = { events: [], problems: [], skipped: 0 };
  const seen = new Set<string>();
  let next: string | null = url;
  for (let page = 0; next && page < MAX_PAGES; page++) {
    const here: string = next;
    let res: Response;
    try {
      res = await doFetch(here, { headers, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) });
    } catch (err) {
      throw failed(`Could not reach the events system: ${why(err)}.`);
    }
    const body = await res.text();
    const json = parseJson(body);
    const theirs = theirMessage(json);
    if (res.status === 404)
      throw failed(
        "The events list was not found on the MCCIA website (HTTP 404). The address may have been moved or switched off: ask the Development Team to check it.",
      );
    if (!res.ok) throw failed(`The events system answered HTTP ${res.status}${theirs ? `: "${theirs}"` : ""}.`);
    if (json === undefined) throw failed(`The events system sent something that is not JSON (HTTP ${res.status}).`);
    if (typeof json === "object" && json !== null && (json as { success?: unknown }).success === false)
      throw failed(`The events system refused: "${theirs ?? "no reason given"}".`);
    const m = mapEvents(json);
    out.skipped += m.skipped;
    for (const p of m.problems) if (out.problems.length < 10) out.problems.push(p);
    for (const e of m.events) {
      if (seen.has(e.event_id)) continue;
      seen.add(e.event_id);
      out.events.push(e);
    }
    if (out.events.length > MAX_EVENTS) throw failed("The events system sent too many events.");
    // only follow the next page when it stays on the same secure address
    let following: string | null = null;
    if (m.next) {
      try {
        const candidate: string = new URL(m.next, here).href;
        if (new URL(candidate).origin === new URL(url).origin && isSecureBase(candidate)) following = candidate;
      } catch {
        /* an unreadable "next" address ends the list */
      }
    }
    next = following;
  }
  if (out.events.length === 0 && out.problems.length > 0 && out.skipped === 0)
    throw failed(out.problems[0] ?? "The reply holds no events.");
  return out;
}

// ---------- applying ----------

function apply(d: MockDb, events: MappedEvent[], adminId: string | null) {
  let created = 0;
  let updated = 0;
  let unchanged = 0;
  const today = istToday();
  for (const ev of events) {
    const row = d.programs.find((p) => p.external_program_id === ev.event_id);
    if (!row) {
      d.programs.push({
        id: uuid(),
        external_program_id: ev.event_id,
        title: ev.title,
        company_id: null,
        start_date: ev.start_date,
        end_date: ev.end_date,
        venue: ev.venue,
        delivery_mode: ev.delivery_mode,
        status: ev.cancelled ? "cancelled" : statusFromDates(ev.start_date, ev.end_date, today),
        show_client_logo: false,
        created_by: adminId,
        created_at: nowIso(),
      });
      created += 1;
      continue;
    }
    const before = JSON.stringify(row);
    row.title = ev.title;
    row.start_date = ev.start_date;
    row.end_date = ev.end_date;
    row.venue = ev.venue;
    row.delivery_mode = ev.delivery_mode;
    // a draft stays a draft; the events system decides the rest
    if (ev.cancelled) row.status = "cancelled";
    else if (row.status !== "draft") row.status = statusFromDates(ev.start_date, ev.end_date, today);
    if (JSON.stringify(row) === before) unchanged += 1;
    else updated += 1;
  }
  return { created, updated, unchanged };
}

// ---------- the sync itself ----------

export async function runEventSync(
  d: MockDb,
  who: { id: string; name: string } | null,
  doFetch: typeof fetch = fetch,
): Promise<EventSyncResult> {
  const source = syncSource();
  if (!source)
    throw new MockError(
      "EVENTS_NOT_CONFIGURED",
      "The address of the MCCIA events system is not set. Ask the Development Team for the events API address and put it in EVENTS_API_URL.",
    );
  if (holder.running) throw new MockError("CONFLICT", "A sync is already running. Please wait a moment.");
  holder.running = true;
  const base = { source, trigger: who ? ("button" as const) : ("automatic" as const), by: who?.name ?? null };
  try {
    const got: Fetched =
      source === "events_api"
        ? await fetchAll(eventsUrl(), doFetch)
        : { events: sampleEvents(), problems: [], skipped: 0 };
    const oldest = addDays(istToday(), -pastDays());
    const recent = got.events.filter((e) => e.end_date >= oldest);
    const applied = apply(d, recent, who?.id ?? null);
    const result: EventSyncResult = {
      at: nowIso(),
      ok: true,
      ...base,
      fetched: got.events.length + got.skipped,
      ...applied,
      older: got.events.length - recent.length,
      skipped: got.skipped,
      problems: got.problems,
      error: null,
    };
    holder.last = result;
    // the history keeps what a person did or what changed, not a line every 30 minutes
    if (who || applied.created + applied.updated > 0 || got.skipped > 0) record(d, who?.id ?? null, result);
    return result;
  } catch (err) {
    const message = err instanceof MockError ? err.message : "The sync stopped because of an unexpected error.";
    const result: EventSyncResult = {
      at: nowIso(),
      ok: false,
      ...base,
      fetched: 0,
      created: 0,
      updated: 0,
      unchanged: 0,
      older: 0,
      skipped: 0,
      problems: [],
      error: message,
    };
    holder.last = result;
    record(d, who?.id ?? null, result);
    throw err;
  } finally {
    holder.running = false;
  }
}

function record(d: MockDb, adminId: string | null, result: EventSyncResult) {
  audit(d, {
    actor_type: adminId ? "admin" : "system",
    actor_id: adminId,
    action: SYNC_ACTION,
    entity_type: "program",
    entity_id: null,
    details: { ...result },
  });
}

/** Sync by itself when it is due. Called on every request; costs nothing when it is not due. Never throws. */
export function autoSyncIfDue(d: MockDb, save: () => void, doFetch: typeof fetch = fetch, now = Date.now()): void {
  const minutes = autoMinutes();
  if (minutes === null || holder.running || now < holder.nextAutoAt) return;
  holder.nextAutoAt = now + minutes * 60_000;
  runEventSync(d, null, doFetch)
    .then(() => save())
    .catch((err: unknown) => {
      holder.nextAutoAt = now + Math.min(minutes * 60_000, RETRY_AFTER_FAILURE_MS);
      save();
      console.error("[events] automatic sync failed:", err instanceof Error ? err.message : err);
    });
}

export function syncStatus(d: MockDb): EventSyncStatus {
  let last = holder.last;
  if (!last) {
    // after a restart: the latest thing the history remembers
    const row = [...d.audit_log].reverse().find((a) => a.action === SYNC_ACTION);
    last = row ? (row.details as unknown as EventSyncResult) : null;
  }
  const source = syncSource();
  return { configured: source !== null, source, auto_minutes: autoMinutes(), last };
}

/** For tests only: forget the remembered state. */
export function resetSyncState() {
  holder.last = null;
  holder.running = false;
  holder.nextAutoAt = 0;
}
