/**
 * Walk-in review: link a walk-in to the registered participant they really are, or keep them as a walk-in.
 * Same behaviour the real backend must have (BACKEND-RULES.md §3a).
 */
import type { EndpointId } from "@/lib/contract/endpoints";
import type { MockDb } from "../db";
import { MockError } from "../http";
import { audit, nowIso } from "../util";
import { toProgramParticipant } from "../views";
import type { Handler } from "./admin";

export interface LinkResult {
  moved_responses: number;
  dropped_duplicate_responses: number;
  moved_qna_questions: number;
  moved_upvotes: number;
  merged_sessions: number;
  target_pp_id: string;
}

export function linkWalkin(
  d: MockDb,
  programId: string,
  walkinParticipantId: string,
  registeredParticipantId: string,
  adminId: string | null,
): LinkResult {
  if (!d.programs.some((p) => p.id === programId)) throw new MockError("NOT_FOUND");
  const walkPp = d.program_participants.find(
    (x) => x.program_id === programId && x.participant_id === walkinParticipantId,
  );
  const targetPp = d.program_participants.find(
    (x) => x.program_id === programId && x.participant_id === registeredParticipantId,
  );
  if (!walkPp || !targetPp) throw new MockError("NOT_FOUND");
  if (walkPp.id === targetPp.id) throw new MockError("CONFLICT", "Choose a different person to link to.");
  if (walkPp.enrolment_source !== "walk_in")
    throw new MockError("CONFLICT", "Only walk-ins can be linked to a registered participant.");
  if (walkPp.linked_into_id) throw new MockError("CONFLICT", "This walk-in has already been linked.");
  if (targetPp.enrolment_source !== "registration" || targetPp.token_revoked_at || targetPp.linked_into_id)
    throw new MockError("CONFLICT", "Link to an active registered participant of this program.");

  const from = walkinParticipantId;
  const to = registeredParticipantId;
  const ts = nowIso();
  const sessionIds = new Set(d.sessions.filter((s) => s.program_id === programId).map((s) => s.id));
  const result: LinkResult = {
    moved_responses: 0,
    dropped_duplicate_responses: 0,
    moved_qna_questions: 0,
    moved_upvotes: 0,
    merged_sessions: 0,
    target_pp_id: targetPp.id,
  };
  const dropped: { session_id: string; slide_id: string; answer: unknown; submitted_at: string }[] = [];

  // 1. responses: move, unless the registered person already answered that slide (their own answer wins)
  for (const r of [...d.responses]) {
    if (r.participant_id !== from || !sessionIds.has(r.session_id)) continue;
    const clash = d.responses.some(
      (o) => o.participant_id === to && o.session_id === r.session_id && o.slide_id === r.slide_id,
    );
    if (clash) {
      dropped.push({ session_id: r.session_id, slide_id: r.slide_id, answer: r.answer, submitted_at: r.submitted_at });
      d.response_items = d.response_items.filter((it) => it.response_id !== r.id);
      d.responses = d.responses.filter((o) => o.id !== r.id);
      result.dropped_duplicate_responses += 1;
    } else {
      r.participant_id = to;
      result.moved_responses += 1;
    }
  }

  // 2. Q&A questions and upvotes
  for (const q of d.qna_questions) {
    if (q.participant_id === from && sessionIds.has(q.session_id)) {
      q.participant_id = to;
      result.moved_qna_questions += 1;
    }
  }
  const programQuestionIds = new Set(d.qna_questions.filter((q) => sessionIds.has(q.session_id)).map((q) => q.id));
  for (const u of [...d.qna_upvotes]) {
    if (u.participant_id !== from || !programQuestionIds.has(u.question_id)) continue;
    if (d.qna_upvotes.some((o) => o.participant_id === to && o.question_id === u.question_id)) {
      d.qna_upvotes = d.qna_upvotes.filter((o) => o !== u);
      const q = d.qna_questions.find((x) => x.id === u.question_id);
      if (q) q.upvote_count = Math.max(0, q.upvote_count - 1);
    } else {
      u.participant_id = to;
      result.moved_upvotes += 1;
    }
  }

  // 3. session participations: one row per person per session
  for (const sp of [...d.session_participations]) {
    if (sp.participant_id !== from || !sessionIds.has(sp.session_id)) continue;
    const mine = d.session_participations.find((o) => o.participant_id === to && o.session_id === sp.session_id);
    if (mine) {
      if (sp.joined_at < mine.joined_at) mine.joined_at = sp.joined_at;
      if (sp.last_seen_at > mine.last_seen_at) mine.last_seen_at = sp.last_seen_at;
      mine.completed_at ??= sp.completed_at;
      mine.last_slide_id ??= sp.last_slide_id;
      if (sp.join_code_used_at && (!mine.join_code_used_at || sp.join_code_used_at > mine.join_code_used_at))
        mine.join_code_used_at = sp.join_code_used_at;
      d.session_participations = d.session_participations.filter((o) => o.id !== sp.id);
    } else {
      sp.participant_id = to;
    }
    result.merged_sessions += 1;
  }

  // 4. the walk-in's phone keeps working, now as the registered person
  for (const jt of d.join_tokens) if (jt.program_participant_id === walkPp.id) jt.program_participant_id = targetPp.id;
  if (
    walkPp.join_code_used_at &&
    (!targetPp.join_code_used_at || walkPp.join_code_used_at > targetPp.join_code_used_at)
  )
    targetPp.join_code_used_at = walkPp.join_code_used_at;

  // 5. close the walk-in enrolment
  walkPp.token_revoked_at = ts;
  walkPp.needs_review = false;
  walkPp.review_reason = null;
  walkPp.linked_into_id = targetPp.id;
  walkPp.linked_at = ts;
  walkPp.linked_by = adminId;
  for (const s of d.sessions) if (sessionIds.has(s.id)) s.version += 1;

  const walkPerson = d.participants.find((p) => p.id === from);
  const targetPerson = d.participants.find((p) => p.id === to);
  audit(d, {
    actor_type: "admin",
    actor_id: adminId,
    action: "participant.link_walkin",
    entity_type: "program_participant",
    entity_id: walkPp.id,
    details: {
      program_id: programId,
      walkin_participant_id: from,
      walkin_name: walkPerson?.full_name ?? null,
      registered_participant_id: to,
      registered_name: targetPerson?.full_name ?? null,
      ...result,
      dropped_duplicates: dropped,
    },
  });
  return result;
}

export const walkinHandlers: Partial<Record<EndpointId, Handler>> = {
  linkWalkin: ({ d, params, body, admin, baseUrl }) => {
    const { registered_participant_id } = body as { registered_participant_id: string };
    const r = linkWalkin(d, params.id!, params.participantId!, registered_participant_id, admin!.id);
    const target = d.program_participants.find((x) => x.id === r.target_pp_id)!;
    const { target_pp_id: _t, ...counts } = r;
    void _t;
    return { ...counts, participant: toProgramParticipant(d, target, baseUrl) };
  },
  markReviewed: ({ d, params, admin, baseUrl }) => {
    const pp = d.program_participants.find(
      (x) => x.program_id === params.id && x.participant_id === params.participantId,
    );
    if (!pp) throw new MockError("NOT_FOUND");
    pp.needs_review = false;
    pp.review_reason = null;
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "participant.mark_reviewed",
      entity_type: "program_participant",
      entity_id: pp.id,
    });
    return toProgramParticipant(d, pp, baseUrl);
  },
};
