/**
 * A stand-in for the Development Team's feedback APIs, so this app can be tested end to end before theirs is connected.
 * It follows their spec (MCCIA_Feedback_Integration): the same two endpoints, the same JSON, the same status codes.
 *   200 valid link / already completed, 400 bad request, 403 invalid or revoked, 410 expired.
 * It is NOT part of our own API and is never used once DEVTEAM_API_BASE_URL is set. The table it keeps
 * (`devteam_feedback_participants`) mirrors their `events_event_feedback_participants`.
 */
import crypto from "node:crypto";
import { z } from "zod";
import type { DevTeamFeedbackParticipantRow, MockDb } from "./db";
import { hashToken, nowIso } from "./util";

export interface DevTeamResult {
  status: number;
  json: Record<string, unknown>;
}

export interface DemoLink {
  event_id: number;
  participant_id: number;
  token: string;
  scenario: "valid" | "completed" | "expired" | "revoked";
  label: string;
}

/** Test links shown on the Dev tools page. The tokens only exist in the mock. */
export const DEMO_LINKS: DemoLink[] = [
  { event_id: 2868, participant_id: 101, token: "demo-valid-token-101", scenario: "valid", label: "Valid link" },
  {
    event_id: 2868,
    participant_id: 105,
    token: "demo-valid-token-105",
    scenario: "valid",
    label: "Valid link (second person)",
  },
  {
    event_id: 2868,
    participant_id: 106,
    token: "demo-valid-token-106",
    scenario: "valid",
    label: "Valid link (third person)",
  },
  {
    event_id: 2868,
    participant_id: 102,
    token: "demo-completed-token-102",
    scenario: "completed",
    label: "Already submitted",
  },
  {
    event_id: 2868,
    participant_id: 103,
    token: "demo-expired-token-103",
    scenario: "expired",
    label: "Expired link (410)",
  },
  {
    event_id: 2868,
    participant_id: 104,
    token: "demo-revoked-token-104",
    scenario: "revoked",
    label: "Revoked link (403)",
  },
  {
    event_id: 2871,
    participant_id: 201,
    token: "demo-valid-token-201",
    scenario: "valid",
    label: "Valid link, other event",
  },
];

export function seedDevTeam(d: MockDb) {
  const ts = nowIso();
  const day = 864e5;
  d.devteam_feedback_participants = DEMO_LINKS.map((l, i) => {
    const done = l.scenario === "completed";
    return {
      id: i + 1,
      event_id: l.event_id,
      participant_id: l.participant_id,
      access_token_hash: hashToken(l.token),
      token_expiry: new Date(Date.now() + (l.scenario === "expired" ? -day : 30 * day)).toISOString(),
      link_sent_at: ts,
      first_opened_at: done ? ts : null,
      completed_at: done ? ts : null,
      status: l.scenario === "revoked" ? "Revoked" : done ? "Completed" : "Pending",
      responses: done ? [{ question_id: 1, answer: "5" }] : null,
      created_at: ts,
      updated_at: ts,
    } satisfies DevTeamFeedbackParticipantRow;
  });
}

const ids = {
  event_id: z.number().int().positive(),
  participant_id: z.number().int().positive(),
  token: z.string().min(8).max(512),
};
const ValidateBody = z.object(ids);
const SaveBody = z.object({
  ...ids,
  responses: z
    .array(
      z.object({
        question_id: z.number().int().positive(),
        question: z.string().trim().max(1000).optional(),
        answer: z.string().trim().min(1).max(5000),
      }),
    )
    .min(1)
    .max(500),
});

const fail = (status: number, message: string, extra: Record<string, unknown> = {}): DevTeamResult => ({
  status,
  json: { success: false, message, ...extra },
});

function sameHash(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

/** The checks both APIs share: token, ids, revoked, already completed, expired (in this order). */
function authorise(
  d: MockDb,
  body: { event_id: number; participant_id: number; token: string },
): { row: DevTeamFeedbackParticipantRow } | { problem: DevTeamResult; row?: DevTeamFeedbackParticipantRow } {
  const row = d.devteam_feedback_participants.find(
    (r) => r.event_id === body.event_id && r.participant_id === body.participant_id,
  );
  // wrong token, or ids that do not match the token: the same answer, so nothing is revealed about which part was wrong
  if (!row || !sameHash(row.access_token_hash, hashToken(body.token)))
    return { problem: fail(403, "This feedback link is not valid.", { valid: false }) };
  if (row.status === "Revoked")
    return { problem: fail(403, "This feedback link is no longer active.", { valid: false }), row };
  if (row.status === "Completed")
    return {
      problem: {
        status: 200,
        json: { success: true, valid: false, status: "Completed", message: "Feedback has already been submitted." },
      },
      row,
    };
  if (Date.parse(row.token_expiry) < Date.now())
    return { problem: fail(410, "This feedback link has expired.", { valid: false }), row };
  return { row };
}

/** API 1: POST /api/feedback/session/validate/ */
export function devTeamValidate(d: MockDb, raw: unknown): DevTeamResult {
  const body = ValidateBody.safeParse(raw);
  if (!body.success) return fail(400, "event_id, participant_id and token are required.");
  const a = authorise(d, body.data);
  if ("problem" in a) return a.problem;
  const row = a.row;
  const ts = nowIso();
  row.first_opened_at ??= ts;
  if (row.status === "Pending") row.status = "Opened";
  row.updated_at = ts;
  return {
    status: 200,
    json: {
      success: true,
      valid: true,
      event_id: row.event_id,
      participant_id: row.participant_id,
      status: row.status,
    },
  };
}

/** API 2: POST /api/feedback/response/save/ */
export function devTeamSave(d: MockDb, raw: unknown): DevTeamResult {
  const body = SaveBody.safeParse(raw);
  if (!body.success) return fail(400, "event_id, participant_id, token and a non-empty responses list are required.");
  const a = authorise(d, body.data);
  if ("problem" in a) {
    // saving twice is a conflict, not a success
    if (a.row?.status === "Completed")
      return fail(409, "Feedback has already been submitted.", { status: "Completed" });
    return a.problem;
  }
  const row = a.row;
  const ts = nowIso();
  row.responses = body.data.responses;
  row.status = "Completed";
  row.completed_at = ts;
  row.first_opened_at ??= ts;
  row.updated_at = ts;
  return {
    status: 200,
    json: {
      success: true,
      message: "Feedback submitted successfully.",
      participant_id: row.participant_id,
      status: "Completed",
    },
  };
}
