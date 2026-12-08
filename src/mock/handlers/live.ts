/** Live sessions (phases 3 and 4): lifecycle, presenter control, quiz timers and scoring, live state, phone state, answers, Q&A. */
import type { EndpointId } from "@/lib/contract/endpoints";
import {
  getSettings,
  isInteractiveType,
  isQuizType,
  isResponseType,
  type ControlRequest,
  type LiveState,
  type ParticipantSlide,
  type ParticipantState,
  type QuizOutcome,
} from "@/lib/schemas";
import { isSelectCorrect, isWithinQuizTime, quizPoints } from "@/lib/rules/scoring";
import { firstName, leaderboardName, matchesAcceptedAnswer } from "@/lib/rules/text";
import { checkAnswer } from "../answers";
import type { MockDb, ResponseRow, SessionRow, SlideRow } from "../db";
import { MockError, type ParticipantAuth } from "../http";
import { computeLeaderboard, computeResults, ensureSlideState, quizEnded, slideState } from "../results";
import { audit, deckSlides, newJoinCode, nowIso, slideOptions, uuid } from "../util";
import { isSessionOpen, toSession, toSlide } from "../views";
import type { Handler } from "./admin";

const ONLINE_WINDOW_MS = 30_000;

function need<T>(x: T | undefined, code: "NOT_FOUND" | "SLIDE_NOT_FOUND" = "NOT_FOUND"): T {
  if (x === undefined) throw new MockError(code);
  return x;
}
const bump = (s: SessionRow) => (s.version += 1);

/** Time limit of a quiz question in seconds (the editor's defaults: 20 to pick, 30 to type). */
export const quizLimitSec = (slide: SlideRow) => slide.time_limit_sec ?? (slide.type === "quiz_type_answer" ? 30 : 20);

function activeEnrolments(d: MockDb, programId: string) {
  return d.program_participants.filter(
    (pp) => pp.program_id === programId && !pp.token_revoked_at && !pp.linked_into_id,
  );
}

function slideStateView(d: MockDb, session: SessionRow, slide: SlideRow) {
  const st = slideState(d, session, slide);
  return {
    slide_id: slide.id,
    results_visible: st.results_visible,
    voting_locked: st.voting_locked,
    quiz_started_at: st.quiz_started_at,
    quiz_ends_at: st.quiz_ends_at,
    quiz_status: isQuizType(slide.type)
      ? !st.quiz_started_at
        ? "not_started"
        : quizEnded(st)
          ? "ended"
          : "running"
      : null,
  } as const;
}

/** Phone-safe slide: no correct answers, no accepted answers, no speaker notes, no correct number. */
export function toParticipantSlide(d: MockDb, slide: SlideRow): ParticipantSlide {
  const settings = { ...slide.settings };
  delete settings.correct_value;
  // Phone-safe hint: with more than one right answer the phone offers "choose all that apply". It never says which.
  if (slide.type === "quiz_select")
    settings.multiple_correct = slideOptions(d, slide.id).filter((o) => o.kind === "option" && o.is_correct).length > 1;
  return {
    id: slide.id,
    position: slide.position,
    type: slide.type,
    title: slide.title,
    description: slide.description,
    image_url: slide.image_url,
    layout: slide.layout,
    settings,
    time_limit_sec: slide.time_limit_sec,
    options: slideOptions(d, slide.id)
      .filter((o) => o.kind !== "accepted_answer")
      .map((o) => ({
        id: o.id,
        position: o.position,
        label: o.label,
        image_url: o.image_url,
        kind: o.kind,
        meta: o.meta,
      })),
  };
}

export function liveStateOf(d: MockDb, session: SessionRow): LiveState {
  const slides = deckSlides(d, session.deck_id);
  const idx = slides.findIndex((s) => s.id === session.current_slide_id);
  const current = idx >= 0 ? slides[idx]! : null;
  const now = Date.now();
  const parts = d.session_participations.filter((sp) => sp.session_id === session.id);
  return {
    server_now: new Date(now).toISOString(),
    version: session.version,
    session: toSession(d, session),
    current_slide: current ? toSlide(d, current) : null,
    current_slide_index: current ? idx : null,
    next_slide: idx >= 0 && slides[idx + 1] ? toSlide(d, slides[idx + 1]!) : null,
    slide_state: current ? slideStateView(d, session, current) : null,
    expected_count: activeEnrolments(d, session.program_id).length,
    joined_count: parts.length,
    online_count: parts.filter((p) => now - Date.parse(p.last_seen_at) < ONLINE_WINDOW_MS).length,
    response_count: current
      ? current.type === "qna"
        ? new Set(
            d.qna_questions
              .filter((q) => q.session_id === session.id && q.slide_id === current.id)
              .map((q) => q.participant_id),
          ).size
        : d.responses.filter((r) => r.session_id === session.id && r.slide_id === current.id).length
      : 0,
    results: current ? computeResults(d, session, current, { kind: "presenter" }) : null,
  };
}

function sessionFor(d: MockDb, auth: ParticipantAuth, sessionId: string) {
  const session = need(d.sessions.find((s) => s.id === sessionId));
  if (session.program_id !== auth.pp.program_id) throw new MockError("NOT_IN_PROGRAM");
  return session;
}

function touchParticipation(d: MockDb, session: SessionRow, auth: ParticipantAuth, ua: string | null) {
  const pid = auth.pp.participant_id;
  const ts = nowIso();
  let sp = d.session_participations.find((x) => x.session_id === session.id && x.participant_id === pid);
  if (!sp) {
    sp = {
      id: uuid(),
      session_id: session.id,
      participant_id: pid,
      joined_at: ts,
      last_seen_at: ts,
      last_slide_id: null,
      completed_at: null,
      join_source: auth.source,
      join_code_used_at: auth.source === "join_code" ? ts : null,
      user_agent: ua,
    };
    d.session_participations.push(sp);
    bump(session); // participant count changed
  } else {
    sp.last_seen_at = ts;
  }
  if (auth.source === "whatsapp_link" && !auth.pp.first_opened_at) auth.pp.first_opened_at = ts;
  return sp;
}

/** What a phone learns about a quiz question, only after the timer has ended. */
function quizOutcomeOf(d: MockDb, session: SessionRow, slide: SlideRow, participantId: string): QuizOutcome {
  const mine = d.responses.find(
    (r) => r.session_id === session.id && r.slide_id === slide.id && r.participant_id === participantId,
  );
  const opts = slideOptions(d, slide.id);
  const lb = computeLeaderboard(d, session, Number.MAX_SAFE_INTEGER, true);
  const me = lb.entries.find((e) => e.participant_id === participantId);
  return {
    slide_id: slide.id,
    answered: !!mine,
    is_correct: !!mine?.is_correct,
    points_awarded: mine?.points_awarded ?? 0,
    correct_option_ids:
      slide.type === "quiz_select" ? opts.filter((o) => o.kind === "option" && o.is_correct).map((o) => o.id) : [],
    accepted_answers:
      slide.type === "quiz_type_answer" ? opts.filter((o) => o.kind === "accepted_answer").map((o) => o.label) : [],
    total_points: me?.points ?? 0,
    rank: me?.rank ?? null,
    total_players: lb.total_players,
  };
}

export function participantStateOf(d: MockDb, session: SessionRow, auth: ParticipantAuth): ParticipantState {
  const pid = auth.pp.participant_id;
  const person = d.participants.find((p) => p.id === pid)!;
  const sp = d.session_participations.find((x) => x.session_id === session.id && x.participant_id === pid) ?? null;
  const mine = d.responses.filter((r) => r.session_id === session.id && r.participant_id === pid);
  const slides = deckSlides(d, session.deck_id);
  const current =
    session.pace_mode === "presenter" ? (slides.find((s) => s.id === session.current_slide_id) ?? null) : null;

  let results: ParticipantState["results"] = null;
  if (current && isInteractiveType(current.type)) {
    const st = slideState(d, session, current);
    const s = current.settings as { show_results_on_phones?: boolean };
    const answered = mine.some((r) => r.slide_id === current.id);
    const allowed =
      current.type === "qna" ||
      (s.show_results_on_phones !== false && st.results_visible && (answered || st.voting_locked));
    if (allowed && !isQuizType(current.type))
      results = computeResults(d, session, current, { kind: "participant", participantId: pid });
  }
  if (current?.type === "leaderboard") results = computeResults(d, session, current, { kind: "projector" });

  const hasQuiz = slides.some((s) => isQuizType(s.type));
  let my_score: ParticipantState["my_score"] = null;
  if (hasQuiz) {
    const lb = computeLeaderboard(d, session, Number.MAX_SAFE_INTEGER, true);
    const me = lb.entries.find((e) => e.participant_id === pid);
    my_score = { points: me?.points ?? 0, rank: me?.rank ?? null, total_players: lb.total_players };
  }

  return {
    server_now: new Date().toISOString(),
    version: session.version,
    session: {
      id: session.id,
      title: session.title,
      pace_mode: session.pace_mode,
      status: session.status,
      opens_at: session.opens_at,
      closes_at: session.closes_at,
      is_open: isSessionOpen(session),
    },
    participant: { id: pid, first_name: firstName(person.full_name), display_name: leaderboardName(person.full_name) },
    join_source: auth.source,
    current_slide: current ? toParticipantSlide(d, current) : null,
    slide_state: current ? slideStateView(d, session, current) : null,
    slides:
      session.pace_mode === "audience"
        ? slides.filter((s) => s.type !== "join_instructions").map((s) => toParticipantSlide(d, s))
        : null,
    last_slide_id: sp?.last_slide_id ?? null,
    completed_at: sp?.completed_at ?? null,
    my_responses: mine.map((r) => ({
      slide_id: r.slide_id,
      answer: r.answer as ParticipantState["my_responses"][number]["answer"],
      submitted_at: r.submitted_at,
      updated_at: r.updated_at,
      moderation_status: r.moderation_status,
    })),
    results,
    quiz_outcome:
      current && isQuizType(current.type) && quizEnded(slideState(d, session, current))
        ? quizOutcomeOf(d, session, current, pid)
        : null,
    my_score,
  };
}

/** The session accepts answers right now: live, and inside its open window. */
function assertOpen(session: SessionRow) {
  if (session.status === "draft") throw new MockError("SESSION_NOT_LIVE");
  if (session.status === "closed") throw new MockError("SESSION_CLOSED");
  if (session.opens_at && Date.parse(session.opens_at) > Date.now()) throw new MockError("SESSION_NOT_OPEN_YET");
  if (session.closes_at && Date.parse(session.closes_at) < Date.now()) throw new MockError("SESSION_CLOSED");
}

function assertAnswerable(d: MockDb, session: SessionRow, slide: SlideRow) {
  assertOpen(session);
  if (session.pace_mode === "presenter" && session.current_slide_id !== slide.id)
    throw new MockError("SLIDE_NOT_ACTIVE");
  if (slideState(d, session, slide).voting_locked) throw new MockError("VOTING_LOCKED");
}

const myResponse = (r: ResponseRow) => ({
  slide_id: r.slide_id,
  answer: r.answer as ParticipantState["my_responses"][number]["answer"],
  submitted_at: r.submitted_at,
  updated_at: r.updated_at,
  moderation_status: r.moderation_status,
});

export const liveHandlers: Partial<Record<EndpointId, Handler>> = {
  startSession: ({ d, params, admin }) => {
    const s = need(d.sessions.find((x) => x.id === params.id));
    if (s.status === "live") throw new MockError("SESSION_ALREADY_LIVE");
    if (s.status === "closed") throw new MockError("SESSION_CLOSED", "This session has ended. Reopen it to continue.");
    s.status = "live";
    s.started_at = nowIso();
    if (s.pace_mode === "presenter" && !s.current_slide_id)
      s.current_slide_id = deckSlides(d, s.deck_id)[0]?.id ?? null;
    bump(s);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "session.start",
      entity_type: "session",
      entity_id: s.id,
    });
    return toSession(d, s);
  },
  endSession: ({ d, params, admin }) => {
    const s = need(d.sessions.find((x) => x.id === params.id));
    if (s.status !== "live") throw new MockError("SESSION_NOT_LIVE");
    s.status = "closed";
    s.ended_at = nowIso();
    bump(s);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "session.end",
      entity_type: "session",
      entity_id: s.id,
    });
    return toSession(d, s);
  },
  reopenSession: ({ d, params, admin }) => {
    const s = need(d.sessions.find((x) => x.id === params.id));
    if (s.status !== "closed") throw new MockError("CONFLICT", "Only a closed session can be reopened.");
    const oldCode = s.join_code;
    if (d.sessions.some((o) => o.id !== s.id && o.status !== "closed" && o.join_code === s.join_code))
      s.join_code = newJoinCode(d);
    s.status = "live";
    s.ended_at = null;
    bump(s);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "session.reopen",
      entity_type: "session",
      entity_id: s.id,
      details: oldCode !== s.join_code ? { old_join_code: oldCode, new_join_code: s.join_code } : {},
    });
    return toSession(d, s);
  },

  controlSession: ({ d, params, body, admin }) => {
    const s = need(d.sessions.find((x) => x.id === params.id));
    if (s.status !== "live") throw new MockError("SESSION_NOT_LIVE");
    const { action, slide_id } = body as ControlRequest;
    const slides = deckSlides(d, s.deck_id);
    const targetId = action === "goto_slide" ? slide_id : (slide_id ?? s.current_slide_id ?? undefined);
    if (action === "goto_slide" && !slide_id)
      throw new MockError("VALIDATION_ERROR", "Choose a slide.", {
        fields: [{ path: "slide_id", message: "Required for goto_slide" }],
      });
    const slide = need(
      slides.find((x) => x.id === targetId),
      "SLIDE_NOT_FOUND",
    );
    const st = () => ensureSlideState(d, s, slide);
    switch (action) {
      case "goto_slide":
        s.current_slide_id = slide.id;
        break;
      case "show_results":
        st().results_visible = true;
        break;
      case "hide_results":
        st().results_visible = false;
        break;
      case "lock":
        st().voting_locked = true;
        break;
      case "unlock":
        st().voting_locked = false;
        break;
      case "reset_slide": {
        const removed = d.responses.filter((r) => r.session_id === s.id && r.slide_id === slide.id);
        const ids = new Set(removed.map((r) => r.id));
        d.response_items = d.response_items.filter((it) => !ids.has(it.response_id));
        d.responses = d.responses.filter((r) => !ids.has(r.id));
        const qIds = new Set(
          d.qna_questions.filter((q) => q.session_id === s.id && q.slide_id === slide.id).map((q) => q.id),
        );
        d.qna_upvotes = d.qna_upvotes.filter((u) => !qIds.has(u.question_id));
        d.qna_questions = d.qna_questions.filter((q) => !qIds.has(q.id));
        d.session_slide_state = d.session_slide_state.filter(
          (x) => !(x.session_id === s.id && x.slide_id === slide.id),
        );
        audit(d, {
          actor_type: "admin",
          actor_id: admin!.id,
          action: "slide.reset",
          entity_type: "slide",
          entity_id: slide.id,
          details: { session_id: s.id, responses_removed: removed.length, questions_removed: qIds.size },
        });
        break;
      }
      case "start_quiz": {
        if (!isQuizType(slide.type)) throw new MockError("SLIDE_NOT_INTERACTIVE", "This slide is not a quiz question.");
        const row = st();
        // already running or finished: starting again only works after "Reset this question"
        if (row.quiz_started_at) break;
        const now = Date.now();
        row.quiz_started_at = new Date(now).toISOString();
        row.quiz_ends_at = new Date(now + quizLimitSec(slide) * 1000).toISOString();
        break;
      }
      case "end_quiz": {
        if (!isQuizType(slide.type)) throw new MockError("SLIDE_NOT_INTERACTIVE", "This slide is not a quiz question.");
        const row = st();
        if (!row.quiz_started_at) throw new MockError("QUIZ_NOT_STARTED");
        // stop the timer now (the answers already in stay; the 1 second grace still applies to slow networks)
        if (!quizEnded(row)) row.quiz_ends_at = new Date().toISOString();
        break;
      }
    }
    bump(s);
    return liveStateOf(d, s);
  },
  liveState: ({ d, params }) => liveStateOf(d, need(d.sessions.find((x) => x.id === params.id))),
  slideResults: ({ d, params }) => {
    const s = need(d.sessions.find((x) => x.id === params.id));
    const slide = need(
      deckSlides(d, s.deck_id).find((x) => x.id === params.slideId),
      "SLIDE_NOT_FOUND",
    );
    const r = computeResults(d, s, slide, { kind: "presenter" });
    if (!r) throw new MockError("SLIDE_NOT_INTERACTIVE");
    return r;
  },
  slideResponders: ({ d, params }) => {
    const s = need(d.sessions.find((x) => x.id === params.id));
    const slide = need(
      deckSlides(d, s.deck_id).find((x) => x.id === params.slideId),
      "SLIDE_NOT_FOUND",
    );
    const answered = new Map<string, string>();
    if (slide.type === "qna") {
      for (const q of d.qna_questions)
        if (q.session_id === s.id && q.slide_id === slide.id && !answered.has(q.participant_id))
          answered.set(q.participant_id, q.created_at);
    } else
      for (const r of d.responses)
        if (r.session_id === s.id && r.slide_id === slide.id) answered.set(r.participant_id, r.submitted_at);
    const joined = new Set(
      d.session_participations.filter((sp) => sp.session_id === s.id).map((sp) => sp.participant_id),
    );
    const name = (id: string) => d.participants.find((p) => p.id === id)?.full_name ?? "Unknown";
    const byName = (a: { full_name: string }, b: { full_name: string }) => a.full_name.localeCompare(b.full_name);
    return {
      slide_id: slide.id,
      responded: [...answered.entries()]
        .map(([participant_id, submitted_at]) => ({ participant_id, full_name: name(participant_id), submitted_at }))
        .sort(byName),
      not_responded: activeEnrolments(d, s.program_id)
        .filter((pp) => !answered.has(pp.participant_id))
        .map((pp) => ({
          participant_id: pp.participant_id,
          full_name: name(pp.participant_id),
          joined: joined.has(pp.participant_id),
        }))
        .sort((a, b) => Number(b.joined) - Number(a.joined) || byName(a, b)),
    };
  },
  leaderboard: ({ d, params, query }) => {
    const s = need(d.sessions.find((x) => x.id === params.id));
    return computeLeaderboard(d, s, Number(query.limit ?? 500), true);
  },
  moderateQna: ({ d, params, body, admin }) => {
    const q = need(d.qna_questions.find((x) => x.id === params.id));
    q.status = (body as { status: typeof q.status }).status;
    const s = d.sessions.find((x) => x.id === q.session_id);
    if (s) bump(s);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "qna.moderate",
      entity_type: "qna_question",
      entity_id: q.id,
      details: { status: q.status },
    });
    const { participant_id: _p, ...pub } = q;
    void _p;
    return pub;
  },
  moderateResponse: ({ d, params, body, admin }) => {
    const r = need(d.responses.find((x) => x.id === params.id));
    r.moderation_status = (
      body as { moderation_status: NonNullable<ResponseRow["moderation_status"]> }
    ).moderation_status;
    const s = d.sessions.find((x) => x.id === r.session_id);
    if (s) bump(s);
    audit(d, {
      actor_type: "admin",
      actor_id: admin!.id,
      action: "response.moderate",
      entity_type: "response",
      entity_id: r.id,
      details: { moderation_status: r.moderation_status },
    });
    return { ok: true };
  },

  // ---------- participant ----------
  participantState: ({ d, params, participant, req }) => {
    const session = sessionFor(d, participant!, params.id!);
    if (session.status === "draft") throw new MockError("SESSION_NOT_LIVE");
    touchParticipation(d, session, participant!, req.headers.get("user-agent"));
    return participantStateOf(d, session, participant!);
  },
  submitResponse: ({ d, params, body, participant }) => {
    const auth = participant!;
    const session = sessionFor(d, auth, params.id!);
    const { slide_id, answer, client_submission_id } = body as {
      slide_id: string;
      answer: unknown;
      client_submission_id: string;
    };
    const slide = need(
      deckSlides(d, session.deck_id).find((x) => x.id === slide_id),
      "SLIDE_NOT_FOUND",
    );
    const pid = auth.pp.participant_id;
    const existing = d.responses.find(
      (r) => r.session_id === session.id && r.slide_id === slide.id && r.participant_id === pid,
    );
    // A retry of something we already stored: answer with what we have, change nothing.
    if (existing && existing.client_submission_id === client_submission_id)
      return { response: myResponse(existing), accepted: true, replayed: true };
    if (!isResponseType(slide.type)) throw new MockError("SLIDE_NOT_INTERACTIVE");
    assertAnswerable(d, session, slide);
    // Quiz: the server clock decides. Never trust a time or a score from the phone.
    const quizState = isQuizType(slide.type) ? slideState(d, session, slide) : null;
    if (quizState) {
      if (!quizState.quiz_started_at || !quizState.quiz_ends_at) throw new MockError("QUIZ_NOT_STARTED");
      if (!isWithinQuizTime(Date.now(), Date.parse(quizState.quiz_ends_at))) throw new MockError("QUIZ_TIME_UP");
    }
    if (existing && !(slide.settings as { allow_change_answer?: boolean }).allow_change_answer)
      throw new MockError("ANSWER_LOCKED");
    const check = checkAnswer(slide, slideOptions(d, slide.id), answer);
    if (!check.ok) throw new MockError("INVALID_ANSWER", check.message);
    const ts = nowIso();
    let isCorrect: boolean | null = null;
    let points: number | null = null;
    let responseTimeMs: number | null = null;
    if (quizState) {
      const opts = slideOptions(d, slide.id);
      isCorrect =
        slide.type === "quiz_select"
          ? isSelectCorrect(
              check.answer.option_ids as string[],
              opts.filter((o) => o.kind === "option" && o.is_correct).map((o) => o.id),
            )
          : matchesAcceptedAnswer(
              String(check.answer.text ?? ""),
              opts.filter((o) => o.kind === "accepted_answer").map((o) => o.label),
            );
      responseTimeMs = Math.max(0, Date.now() - Date.parse(quizState.quiz_started_at!));
      const scoring = getSettings(slide.type === "quiz_select" ? "quiz_select" : "quiz_type_answer", slide.settings);
      points = quizPoints({
        isCorrect,
        responseTimeMs,
        timeLimitSec: quizLimitSec(slide),
        pointsEnabled: scoring.points_enabled,
        speedBonus: scoring.speed_bonus,
      });
    }
    const moderation =
      slide.type === "open_ended" && getSettings("open_ended", slide.settings).moderation ? "pending" : null;
    let row: ResponseRow;
    if (existing) {
      existing.answer = check.answer;
      existing.updated_at = ts;
      existing.client_submission_id = client_submission_id;
      existing.moderation_status = moderation;
      d.response_items = d.response_items.filter((it) => it.response_id !== existing.id);
      row = existing;
    } else {
      row = {
        id: uuid(),
        session_id: session.id,
        slide_id: slide.id,
        participant_id: pid,
        answer: check.answer,
        is_correct: isCorrect,
        points_awarded: points,
        response_time_ms: responseTimeMs,
        moderation_status: moderation,
        client_submission_id,
        submitted_at: ts,
        updated_at: ts,
      };
      d.responses.push(row);
    }
    for (const it of check.items) d.response_items.push({ id: uuid(), response_id: row.id, ...it });
    // one participation row per person, whichever token they used
    const sp = d.session_participations.find((x) => x.session_id === session.id && x.participant_id === pid);
    if (sp) sp.last_seen_at = ts;
    bump(session);
    return { response: myResponse(row), accepted: true, replayed: false };
  },
  createQna: ({ d, params, body, participant }) => {
    const auth = participant!;
    const session = sessionFor(d, auth, params.id!);
    const { slide_id, text } = body as { slide_id: string; text: string };
    const slide = need(
      deckSlides(d, session.deck_id).find((x) => x.id === slide_id),
      "SLIDE_NOT_FOUND",
    );
    if (slide.type !== "qna") throw new MockError("SLIDE_NOT_INTERACTIVE");
    assertAnswerable(d, session, slide);
    const s = getSettings("qna", slide.settings);
    const pid = auth.pp.participant_id;
    if (text.trim().length > s.char_limit)
      throw new MockError("VALIDATION_ERROR", `Keep it under ${s.char_limit} characters.`, {
        fields: [{ path: "text", message: `Keep it under ${s.char_limit} characters.` }],
      });
    const mine = d.qna_questions.filter(
      (q) => q.session_id === session.id && q.slide_id === slide.id && q.participant_id === pid,
    ).length;
    if (mine >= s.max_questions_per_participant) throw new MockError("QNA_LIMIT_REACHED");
    const q = {
      id: uuid(),
      session_id: session.id,
      slide_id: slide.id,
      participant_id: pid,
      text: text.trim(),
      status: s.moderation ? ("pending" as const) : ("visible" as const),
      upvote_count: 0,
      created_at: nowIso(),
    };
    d.qna_questions.push(q);
    bump(session);
    const { participant_id: _p, ...pub } = q;
    void _p;
    return pub;
  },
  upvoteQna: ({ d, params, participant }) => {
    const auth = participant!;
    const q = need(d.qna_questions.find((x) => x.id === params.id));
    const session = sessionFor(d, auth, q.session_id);
    if (session.status !== "live") throw new MockError("SESSION_CLOSED");
    const slide = d.slides.find((x) => x.id === q.slide_id)!;
    if (!getSettings("qna", slide.settings).allow_upvotes)
      throw new MockError("VOTING_LOCKED", "Upvotes are off for this question board.");
    if (q.status !== "visible" && q.status !== "answered") throw new MockError("NOT_FOUND");
    const pid = auth.pp.participant_id;
    const i = d.qna_upvotes.findIndex((u) => u.question_id === q.id && u.participant_id === pid);
    if (i >= 0) {
      d.qna_upvotes.splice(i, 1);
      q.upvote_count = Math.max(0, q.upvote_count - 1);
    } else {
      d.qna_upvotes.push({ question_id: q.id, participant_id: pid, created_at: nowIso() });
      q.upvote_count += 1;
    }
    bump(session);
    return { question_id: q.id, upvote_count: q.upvote_count, upvoted_by_me: i < 0 };
  },

  // ---------- participant: quiz score and self-paced flow (phase 4) ----------
  myScore: ({ d, params, participant }) => {
    const session = sessionFor(d, participant!, params.id!);
    const pid = participant!.pp.participant_id;
    const questionCount = deckSlides(d, session.deck_id).filter((s) => isQuizType(s.type)).length;
    const lb = computeLeaderboard(d, session, Number.MAX_SAFE_INTEGER, true);
    const me = lb.entries.find((e) => e.participant_id === pid);
    return {
      session_id: session.id,
      points: me?.points ?? 0,
      rank: me?.rank ?? null,
      total_players: lb.total_players,
      correct_count: me?.correct_count ?? 0,
      question_count: questionCount,
    };
  },
  saveProgress: ({ d, params, body, participant, req }) => {
    const session = sessionFor(d, participant!, params.id!);
    if (session.status === "closed") throw new MockError("SESSION_CLOSED");
    const { last_slide_id } = body as { last_slide_id: string };
    const slide = need(
      deckSlides(d, session.deck_id).find((x) => x.id === last_slide_id),
      "SLIDE_NOT_FOUND",
    );
    const sp = touchParticipation(d, session, participant!, req.headers.get("user-agent"));
    sp.last_slide_id = slide.id;
    return { ok: true };
  },
  completeSession: ({ d, params, participant, req }) => {
    const auth = participant!;
    const session = sessionFor(d, auth, params.id!);
    assertOpen(session);
    const pid = auth.pp.participant_id;
    const answered = new Set(
      d.responses.filter((r) => r.session_id === session.id && r.participant_id === pid).map((r) => r.slide_id),
    );
    const missing = deckSlides(d, session.deck_id).find(
      (s) => isResponseType(s.type) && (s.settings as { required?: boolean }).required === true && !answered.has(s.id),
    );
    if (missing)
      throw new MockError("INVALID_ANSWER", `Please answer "${missing.title || "this question"}" before you submit.`);
    const sp = touchParticipation(d, session, auth, req.headers.get("user-agent"));
    sp.completed_at ??= nowIso();
    bump(session);
    return { ok: true };
  },
};
