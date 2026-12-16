import { AsyncLocalStorage } from "node:async_hooks";
import os from "node:os";
import { isProduction } from "./mode";
import { safeEqual } from "./password";
import { readSession, signedSessionsOn } from "./signedSession";
import { hashToken } from "./util";
import { ERROR_CODES, type ErrorCode } from "@/lib/schemas";
import type { AdminUserRow, MockDb, ProgramParticipantRow, JoinTokenRow, TrainerRow } from "./db";

export class MockError extends Error {
  constructor(
    public code: ErrorCode,
    message?: string,
    public details?: Record<string, unknown>,
  ) {
    super(message ?? ERROR_CODES[code].message);
  }
}

export function errorResponse(code: ErrorCode, message?: string, details?: Record<string, unknown>) {
  return Response.json(
    { error: { code, message: message ?? ERROR_CODES[code].message, ...(details ? { details } : {}) } },
    { status: ERROR_CODES[code].status },
  );
}

// ---------- auth context ----------

export interface ParticipantAuth {
  pp: ProgramParticipantRow;
  source: "whatsapp_link" | "join_code";
  joinToken: JoinTokenRow | null;
}

export interface Ctx {
  req: Request;
  d: MockDb;
  params: Record<string, string>;
  query: Record<string, unknown>;
  body: unknown;
  admin: AdminUserRow | null;
  participant: ParticipantAuth | null;
  /** Set on trainer read-only link endpoints. */
  trainer?: TrainerRow | null;
  ip: string;
  baseUrl: string;
}

export function resolveAdmin(d: MockDb, req: Request): AdminUserRow {
  const h = req.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  if (!m) throw new MockError("UNAUTHORIZED");
  let user: AdminUserRow | undefined;
  const signedFor = signedSessionsOn() ? readSession(m[1]) : null;
  if (signedFor) {
    // testing mode without a database: the token was signed by any server copy, so find the person by email
    user = d.admin_users.find((u) => u.email.toLowerCase() === signedFor);
  } else {
    const tok = d.admin_tokens.find((t) => t.token === m[1]);
    if (!tok || new Date(tok.expires_at).getTime() < Date.now()) throw new MockError("UNAUTHORIZED");
    user = d.admin_users.find((u) => u.id === tok.admin_user_id);
  }
  if (!user) throw new MockError("UNAUTHORIZED");
  if (!user.is_active) throw new MockError("ACCOUNT_DISABLED");
  return user;
}

export function resolveParticipant(d: MockDb, req: Request): ParticipantAuth {
  const token = req.headers.get("x-participant-token")?.trim();
  if (!token) throw new MockError("TOKEN_MISSING");
  const now = Date.now();
  const pp = d.program_participants.find((p) => p.access_token === token);
  if (pp) {
    if (pp.token_revoked_at) throw new MockError("TOKEN_REVOKED");
    if (pp.token_expires_at && new Date(pp.token_expires_at).getTime() < now) throw new MockError("TOKEN_EXPIRED");
    return { pp, source: "whatsapp_link", joinToken: null };
  }
  const jt = d.join_tokens.find((j) => j.token === token);
  if (jt) {
    const owner = d.program_participants.find((p) => p.id === jt.program_participant_id);
    if (!owner) throw new MockError("TOKEN_INVALID");
    if (jt.revoked_at || owner.token_revoked_at) throw new MockError("TOKEN_REVOKED");
    if (new Date(jt.expires_at).getTime() < now) throw new MockError("TOKEN_EXPIRED");
    return { pp: owner, source: "join_code", joinToken: jt };
  }
  const hash = hashToken(token);
  if (d.revoked_access_tokens.some((r) => r.token_hash === hash)) throw new MockError("TOKEN_REVOKED");
  throw new MockError("TOKEN_INVALID");
}

/** The trainer behind a read-only link (X-Trainer-Token). */
export function resolveTrainerView(d: MockDb, req: Request): TrainerRow {
  const token = req.headers.get("x-trainer-token")?.trim();
  if (!token) throw new MockError("TOKEN_MISSING");
  const row = d.trainer_view_tokens.find((t) => t.token === token);
  if (!row) throw new MockError("TOKEN_INVALID");
  if (row.revoked_at) throw new MockError("TOKEN_REVOKED");
  if (new Date(row.expires_at).getTime() < Date.now()) throw new MockError("TOKEN_EXPIRED");
  const trainer = d.trainers.find((t) => t.id === row.trainer_id);
  if (!trainer) throw new MockError("TOKEN_INVALID");
  return trainer;
}

/**
 * The registration portal's key (header X-API-Key). Production: PORTAL_API_KEY, and without it the portal endpoints
 * stay shut. Local testing: MOCK_PORTAL_API_KEY, else the well-known test key.
 */
export function portalKeyValid(req: Request): boolean {
  const key = req.headers.get("x-api-key");
  const expected = isProduction()
    ? (process.env.PORTAL_API_KEY ?? "")
    : process.env.MOCK_PORTAL_API_KEY || "dev-portal-key";
  if (!key || !expected) return false;
  return safeEqual(Buffer.from(key), Buffer.from(expected));
}

// ---------- rate limiting (sliding window) ----------
// Counters live in memory, except on Vercel where many copies of the server run at once: there each request keeps them
// in a table that is saved with the data (withSharedRateLimits), so a guesser cannot use a different copy for every try.

const g = globalThis as unknown as { __mcciaRate?: Map<string, number[]> };
const hits: Map<string, number[]> = (g.__mcciaRate ??= new Map());

interface Counters {
  get(key: string): number[] | undefined;
  set(key: string, list: number[]): void;
}
const memory: Counters = { get: (k) => hits.get(k), set: (k, v) => void hits.set(k, v) };
const scope = new AsyncLocalStorage<Counters>();
const counters = (): Counters => scope.getStore() ?? memory;

/** The longest window used anywhere (15 minutes): older hits can never matter again. */
const LONGEST_WINDOW_MS = 15 * 60_000;

/** Run `work` with the counters kept in `table`, a plain object that the caller saves with the rest of the data. */
export function withSharedRateLimits<T>(table: Record<string, number[]>, work: () => Promise<T>): Promise<T> {
  const now = Date.now();
  for (const [key, list] of Object.entries(table)) {
    const fresh = list.filter((t) => now - t < LONGEST_WINDOW_MS);
    if (fresh.length === 0) delete table[key];
    else if (fresh.length !== list.length) table[key] = fresh;
  }
  const shared: Counters = {
    get: (k) => table[k],
    set: (k, v) => {
      if (v.length === 0) delete table[k];
      else table[k] = v;
    },
  };
  return scope.run(shared, work);
}

/** Seconds to wait if `key` already has `max` recorded failures inside the window, else null. Records nothing. */
export function rateLimitCheck(key: string, max: number, windowMs: number): number | null {
  const now = Date.now();
  const c = counters();
  const list = (c.get(key) ?? []).filter((t) => now - t < windowMs);
  c.set(key, list);
  return list.length >= max ? Math.ceil((windowMs - (now - list[0]!)) / 1000) : null;
}

/** Record one failure for `key` (see rateLimitCheck). */
export function rateLimitFail(key: string, windowMs: number) {
  const now = Date.now();
  const c = counters();
  const list = (c.get(key) ?? []).filter((t) => now - t < windowMs);
  list.push(now);
  c.set(key, list);
}

/** Returns seconds to wait if over the limit, else null and records the hit. */
export function rateLimit(key: string, max: number, windowMs: number): number | null {
  const now = Date.now();
  const c = counters();
  const list = (c.get(key) ?? []).filter((t) => now - t < windowMs);
  if (list.length >= max) {
    c.set(key, list);
    return Math.ceil((windowMs - (now - list[0]!)) / 1000);
  }
  list.push(now);
  c.set(key, list);
  return null;
}

export function clearRateLimits() {
  hits.clear();
}

// ---------- URLs ----------

export function lanAddresses(): string[] {
  const out: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) out.push(a.address);
  }
  return out;
}

/**
 * Base URL used in personalised links. NEXT_PUBLIC_APP_BASE_URL wins. Otherwise the request's own
 * origin, except that localhost is swapped for the LAN IP so links work on a phone on the same Wi-Fi.
 */
export function publicBaseUrl(req: Request): string {
  const env = process.env.NEXT_PUBLIC_APP_BASE_URL;
  if (env) return env.replace(/\/$/, "");
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const [hostname, port] = host.split(":");
  if (hostname === "localhost" || hostname === "127.0.0.1") {
    const lan = lanAddresses()[0];
    if (lan) return `${proto}://${lan}${port ? `:${port}` : ""}`;
  }
  return `${proto}://${host}`;
}

export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}
