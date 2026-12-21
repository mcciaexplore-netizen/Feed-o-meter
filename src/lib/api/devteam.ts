/**
 * The Development Team's two feedback APIs (docs/DEVTEAM-INTEGRATION.md).
 *   API 1  POST /session/validate/   when the participant opens the link
 *   API 2  POST /response/save/      when the participant presses Submit (all answers in one request)
 * The token is the credential: it is sent unchanged in both calls, never logged, and never put in a URL we call.
 * Every reply is judged by the HTTP status AND the JSON body, as the spec asks.
 */
import { env } from "@/lib/env";

export interface LinkParams {
  eventId: number;
  participantId: number;
  token: string;
}

export interface ApiResponseItem {
  question_id: number;
  /** The question as the participant read it (the slide title; "title: statement" on a rating slide). */
  question?: string;
  answer: string;
}

export type ValidateOutcome =
  | { kind: "valid"; status: string }
  | { kind: "completed" }
  | { kind: "invalid"; message?: string } // invalid or revoked (403), or valid:false
  | { kind: "expired"; message?: string } // 410
  | { kind: "bad_request"; message?: string } // 400
  | { kind: "network" }
  | { kind: "error"; message?: string };

export type SaveOutcome =
  | { kind: "saved" }
  | { kind: "completed" } // already submitted earlier
  | { kind: "invalid"; message?: string }
  | { kind: "expired"; message?: string }
  | { kind: "bad_request"; message?: string }
  | { kind: "network" }
  | { kind: "error"; message?: string };

interface Reply {
  status: number;
  json: Record<string, unknown> | null;
}

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : undefined);
const messageOf = (j: Reply["json"]) => text(j?.message) ?? text(j?.error) ?? text(j?.detail);

/** The service could not be reached (our proxy answers 502, 503 or 504): nothing was decided, so trying again is safe. */
const unreachable = (status: number) => status === 502 || status === 503 || status === 504;

/** Judge the reply of API 1. */
export function mapValidate({ status, json }: Reply): ValidateOutcome {
  if (unreachable(status)) return { kind: "network" };
  const completed = json?.status === "Completed";
  if (status === 200) {
    if (completed) return { kind: "completed" };
    if (json?.success === true && json?.valid === true) return { kind: "valid", status: text(json.status) ?? "Opened" };
    return { kind: "invalid", message: messageOf(json) };
  }
  if (completed && status === 409) return { kind: "completed" };
  if (status === 400) return { kind: "bad_request", message: messageOf(json) };
  if (status === 403) return { kind: "invalid", message: messageOf(json) };
  if (status === 410) return { kind: "expired", message: messageOf(json) };
  return { kind: "error", message: messageOf(json) };
}

/** Judge the reply of API 2. Success needs the 200 AND success = true. */
export function mapSave({ status, json }: Reply): SaveOutcome {
  if (status === 200 && json?.success === true) return { kind: "saved" };
  if (unreachable(status)) return { kind: "network" };
  if (json?.status === "Completed" && json?.success !== true) return { kind: "completed" };
  if (status === 400) return { kind: "bad_request", message: messageOf(json) };
  if (status === 403) return { kind: "invalid", message: messageOf(json) };
  if (status === 410) return { kind: "expired", message: messageOf(json) };
  return { kind: "error", message: messageOf(json) };
}

/** Where to send the call: this app's server (proxy) or the Development Team's address (direct). */
export function devTeamUrl(path: "/session/validate/" | "/response/save/"): string {
  // their API wants the trailing slash; this app's own proxy route does not (a slash would cost a redirect)
  if (env.devTeamMode === "direct" && env.devTeamDirectBase) return `${env.devTeamDirectBase}${path}`;
  return `/api/devteam${path.replace(/\/$/, "")}`;
}

const TIMEOUT_MS = 20_000;

async function post(path: Parameters<typeof devTeamUrl>[0], body: unknown): Promise<Reply | "network"> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(devTeamUrl(path), {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(body),
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
      signal: controller.signal,
    });
    let json: Reply["json"] = null;
    try {
      const parsed: unknown = JSON.parse(await res.text());
      json =
        parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
    } catch {
      json = null; // not JSON (for example an HTML error page): judged by the status alone
    }
    return { status: res.status, json };
  } catch {
    return "network"; // no connection, a timeout or a blocked request (CORS)
  } finally {
    clearTimeout(timer);
  }
}

const idsAndToken = (p: LinkParams) => ({ event_id: p.eventId, participant_id: p.participantId, token: p.token });

/** API 1: is this link good? Call it when the page opens, before any question is shown. */
export async function validateFeedbackLink(p: LinkParams): Promise<ValidateOutcome> {
  const reply = await post("/session/validate/", idsAndToken(p));
  return reply === "network" ? { kind: "network" } : mapValidate(reply);
}

/** API 2: save every answer in one request. The success message may only show after `saved`. */
export async function saveFeedbackResponses(p: LinkParams, responses: ApiResponseItem[]): Promise<SaveOutcome> {
  const reply = await post("/response/save/", { ...idsAndToken(p), responses });
  return reply === "network" ? { kind: "network" } : mapSave(reply);
}
