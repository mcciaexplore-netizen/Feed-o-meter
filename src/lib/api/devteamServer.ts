/**
 * Server side of the Development Team integration ("proxy" mode). The browser calls this app's own server and the server
 * calls the Development Team's API. That needs no CORS setting on their side, keeps their address out of the browser,
 * and lets us limit guessing. Nothing here logs the token or the answers.
 *
 * Which API answers:
 *  - DEVTEAM_API_BASE_URL set              → the Development Team's real API (the default for production)
 *  - not set, and NEXT_PUBLIC_USE_MOCK=true → the built-in stand-in (src/mock/devteam.ts), for local testing
 *  - neither                               → 503 "not configured"
 */
import { z } from "zod";
import { isSecureBase } from "@/lib/secureUrl";
import { clientIp, rateLimit, rateLimitCheck, rateLimitFail } from "@/mock/http";
import { devTeamSave, devTeamValidate } from "@/mock/devteam";
import { isProduction } from "@/mock/mode";
import { recordEventSubmission } from "@/mock/eventStats";
import { db, persist } from "@/mock/store";

const ids = {
  event_id: z.number().int().positive(),
  participant_id: z.number().int().positive(),
  token: z.string().min(8).max(512),
};
const Bodies = {
  validate: z.object(ids),
  save: z.object({
    ...ids,
    responses: z
      .array(
        z.object({
          question_id: z.number().int().positive(),
          question: z.string().trim().max(1000).optional(), // the question text; must be listed or this check drops it
          answer: z.string().trim().min(1).max(5000),
        }),
      )
      .min(1)
      .max(500),
  }),
};
const PATHS = { validate: "/session/validate/", save: "/response/save/" } as const;
// Only FAILED attempts (400 and 403: a wrong or invalid link) are limited, because a training hall shares one Wi-Fi
// address. A generous cap on all calls still stops a flood.
const MAX_FAILURES = 30; // per IP per 15 minutes
const MAX_CALLS_PER_MINUTE = 1200; // per IP
const MAX_BODY_BYTES = 256 * 1024;
const UPSTREAM_TIMEOUT_MS = 15_000;

/** The first words of an unexpected reply for the server log: one line, the token blanked out, short. */
function snippet(text: string, token: string): string {
  const oneLine = text.replaceAll(token, "<token>").replace(/\s+/g, " ").trim();
  return oneLine.length > 200 ? `${oneLine.slice(0, 200)}…` : oneLine || "(empty)";
}

/** Why a call to their server failed, in a few words (for example "timeout" or "ENOTFOUND"). Never the request. */
function describeError(err: unknown): string {
  if (!(err instanceof Error)) return "unknown";
  const cause = (err as { cause?: { code?: unknown } }).cause;
  const code = typeof cause?.code === "string" ? ` (${cause.code})` : "";
  return `${err.name}: ${err.message}${code}`;
}

const isSuccess = (json: unknown) =>
  typeof json === "object" && json !== null && (json as { success?: unknown }).success === true;

/**
 * A feedback was accepted: add it to the live counter of the main screen. Only the question numbers are counted, never
 * the answers. Vercel has no lasting disk, so there the counter stays off (see docs/EVENTS-SYNC.md). It can never make
 * a submission fail: the answers are already safe with the Development Team.
 */
function countSubmission(data: unknown) {
  if (process.env.VERCEL) return;
  const save = data as z.infer<typeof Bodies.save>;
  try {
    recordEventSubmission(
      db(),
      save.event_id,
      save.responses.map((r) => r.question_id),
    );
    persist();
  } catch (err) {
    console.error("[devteam] the live counter could not be updated:", err instanceof Error ? err.message : err);
  }
}

const reply = (status: number, json: unknown) =>
  Response.json(json, { status, headers: { "Cache-Control": "no-store" } });
const fail = (status: number, message: string) => reply(status, { success: false, message });

export async function handleDevTeam(kind: keyof typeof Bodies, req: Request): Promise<Response> {
  const ip = clientIp(req);
  const failKey = `devteam:fail:${ip}`;
  const wait =
    rateLimitCheck(failKey, MAX_FAILURES, 15 * 60_000) ?? rateLimit(`devteam:all:${ip}`, MAX_CALLS_PER_MINUTE, 60_000);
  if (wait !== null) return fail(429, "Too many attempts. Please wait a minute and try again.");
  const res = await answer(kind, req);
  if (res.status === 400 || res.status === 403) rateLimitFail(failKey, 15 * 60_000);
  return res;
}

async function answer(kind: keyof typeof Bodies, req: Request): Promise<Response> {
  const raw = await req.text();
  if (raw.length > MAX_BODY_BYTES) return fail(400, "That request is too large.");
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return fail(400, "The request is not valid JSON.");
  }
  const body = Bodies[kind].safeParse(json);
  if (!body.success)
    return fail(
      400,
      kind === "save"
        ? "event_id, participant_id, token and a non-empty responses list are required."
        : "event_id, participant_id and token are required.",
    );

  const base = (process.env.DEVTEAM_API_BASE_URL ?? "").replace(/\/$/, "");
  if (base) {
    // a mistyped http:// address would send every token in the clear: refuse instead of sending
    if (!isSecureBase(base)) return fail(503, "The feedback service address must start with https://.");
    try {
      const res = await fetch(`${base}${PATHS[kind]}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          // production: a shared secret both teams agree on (spec section 8D). Empty = not used.
          ...(process.env.DEVTEAM_APP_KEY ? { "X-App-Key": process.env.DEVTEAM_APP_KEY } : {}),
        },
        body: JSON.stringify(body.data),
        cache: "no-store",
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      const text = await res.text();
      let upstream: unknown;
      try {
        upstream = JSON.parse(text);
      } catch {
        // their page is not passed on to the visitor, but the server log says what it was (for us to read, never the token)
        console.error(
          `[devteam] ${kind}: their server answered HTTP ${res.status} with something that is not JSON ` +
            `(${res.headers.get("content-type") ?? "no content type"}). Start of it: ${snippet(text, body.data.token)}`,
        );
        return fail(502, `The feedback service sent an unexpected reply (HTTP ${res.status}).`);
      }
      if (kind === "save" && res.status === 200 && isSuccess(upstream)) countSubmission(body.data);
      return reply(res.status, upstream);
    } catch (err) {
      console.error(`[devteam] ${kind}: their server could not be reached: ${describeError(err)}`);
      return fail(502, "The feedback service could not be reached.");
    }
  }

  // the stand-in has demo links built in, so it never answers on a real installation
  if (process.env.NEXT_PUBLIC_USE_MOCK === "true" && !isProduction()) {
    const out = kind === "validate" ? devTeamValidate(db(), body.data) : devTeamSave(db(), body.data);
    persist();
    if (kind === "save" && out.status === 200 && isSuccess(out.json)) countSubmission(body.data);
    return reply(out.status, out.json);
  }
  return fail(503, "The feedback service is not configured yet.");
}
