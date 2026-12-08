/** Quiz timing and scoring (BACKEND-RULES.md §6) and the self-paced flow, tested on the mock handlers with fresh seed data. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LiveState, ParticipantState } from "@/lib/schemas";
import { quizPoints } from "@/lib/rules/scoring";
import type { MockDb, SessionRow } from "./db";
import { MockError, resolveParticipant, type Ctx } from "./http";
import { deckHandlers } from "./handlers/decks";
import { liveHandlers, quizLimitSec } from "./handlers/live";
import { buildSeed } from "./seed";
import { deckSlides, slideOptions } from "./util";

let d: MockDb;
let n = 0;
const T0 = Date.parse("2026-12-13T10:00:00.000Z");
const admin = () => d.admin_users[0]!;
function ctx(over: Partial<Ctx>): Ctx {
  return {
    req: new Request("http://localhost/t"),
    d,
    params: {},
    query: {},
    body: undefined,
    admin: admin(),
    participant: null,
    ip: `10.8.0.${++n}`,
    baseUrl: "http://localhost:3000",
    ...over,
  };
}
const auth = (token: string) =>
  resolveParticipant(d, new Request("http://x", { headers: { "x-participant-token": token } }));
const call = <T>(name: keyof typeof liveHandlers, over: Partial<Ctx>) => liveHandlers[name]!(ctx(over)) as T;
function errCode(fn: () => unknown) {
  try {
    fn();
  } catch (e) {
    if (e instanceof MockError) return e.code;
    throw e;
  }
  return "no error";
}

function makeSession(category: "quiz" | "feedback", pace: "presenter" | "audience"): SessionRow {
  const program = d.programs.find((p) => p.title === "Effective Communication")!;
  const tpl = d.decks.find((x) => x.is_template && x.template_category === category)!;
  const created = deckHandlers.createSession!(
    ctx({
      params: { id: program.id },
      body: { title: "Test", template_deck_id: tpl.id, pace_mode: pace, allow_walkins: false, results_hidden: false },
    }),
  ) as { id: string };
  return d.sessions.find((s) => s.id === created.id)!;
}

let session: SessionRow;
let tokens: string[];
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(T0);
  d = buildSeed();
  const program = d.programs.find((p) => p.title === "Effective Communication")!;
  tokens = d.program_participants.filter((pp) => pp.program_id === program.id).map((pp) => pp.access_token);
});
afterEach(() => vi.useRealTimers());

const control = (action: string, slideId?: string) =>
  call<LiveState>("controlSession", { params: { id: session.id }, body: { action, slide_id: slideId } });
const state = (token: string) =>
  call<ParticipantState>("participantState", { params: { id: session.id }, participant: auth(token) });
const submit = (token: string, slideId: string, answer: unknown, sub = `sub-${++n}-xxxx`) =>
  call<{ replayed: boolean; response: Record<string, unknown> }>("submitResponse", {
    params: { id: session.id },
    participant: auth(token),
    body: { slide_id: slideId, answer, client_submission_id: sub },
  });
const quizSelect = () => deckSlides(d, session.deck_id).filter((s) => s.type === "quiz_select");
const correctIds = (slideId: string) =>
  slideOptions(d, slideId)
    .filter((o) => o.is_correct)
    .map((o) => o.id);
const wrongId = (slideId: string) => slideOptions(d, slideId).find((o) => !o.is_correct)!.id;
const rowOf = (token: string, slideId: string) =>
  d.responses.find((r) => r.slide_id === slideId && r.participant_id === auth(token).pp.participant_id)!;

function startQuizOn(slideId: string) {
  call("startSession", { params: { id: session.id } });
  control("goto_slide", slideId);
  return control("start_quiz");
}

describe("quiz timer", () => {
  beforeEach(() => {
    session = makeSession("quiz", "presenter");
  });

  it("start_quiz sets the window from the time limit; starting again changes nothing; reset allows a restart", () => {
    const q = quizSelect()[0]!;
    const live = startQuizOn(q.id);
    const L = quizLimitSec(q) * 1000;
    expect(live.slide_state?.quiz_status).toBe("running");
    expect(Date.parse(live.slide_state!.quiz_ends_at!) - Date.parse(live.slide_state!.quiz_started_at!)).toBe(L);
    vi.setSystemTime(T0 + 5000);
    const again = control("start_quiz");
    expect(again.slide_state?.quiz_started_at).toBe(live.slide_state?.quiz_started_at);
    control("reset_slide");
    expect(control("start_quiz").slide_state?.quiz_started_at).toBe(new Date(T0 + 5000).toISOString());
  });

  it("only quiz questions can be timed; ending needs a started timer", () => {
    call("startSession", { params: { id: session.id } });
    const heading = deckSlides(d, session.deck_id).find((s) => s.type === "join_instructions")!;
    control("goto_slide", heading.id);
    expect(errCode(() => control("start_quiz"))).toBe("SLIDE_NOT_INTERACTIVE");
    control("goto_slide", quizSelect()[0]!.id);
    expect(errCode(() => control("end_quiz"))).toBe("QUIZ_NOT_STARTED");
  });

  it("end_quiz stops the timer now", () => {
    const q = quizSelect()[0]!;
    startQuizOn(q.id);
    vi.setSystemTime(T0 + 3000);
    const live = control("end_quiz");
    expect(live.slide_state?.quiz_status).toBe("ended");
    expect(live.slide_state?.quiz_ends_at).toBe(new Date(T0 + 3000).toISOString());
  });
});

describe("quiz answers", () => {
  let q: ReturnType<typeof quizSelect>[number];
  beforeEach(() => {
    session = makeSession("quiz", "presenter");
    q = quizSelect()[0]!;
  });

  it("refuses answers before the timer starts", () => {
    call("startSession", { params: { id: session.id } });
    control("goto_slide", q.id);
    expect(errCode(() => submit(tokens[0]!, q.id, { option_ids: correctIds(q.id) }))).toBe("QUIZ_NOT_STARTED");
  });

  it("scores a correct answer from the server clock, and never says whether it was right in the receipt", () => {
    startQuizOn(q.id);
    vi.setSystemTime(T0 + 5000);
    const receipt = submit(tokens[0]!, q.id, { option_ids: correctIds(q.id) });
    const row = rowOf(tokens[0]!, q.id);
    const L = quizLimitSec(q);
    expect(row.response_time_ms).toBe(5000);
    expect(row.is_correct).toBe(true);
    expect(row.points_awarded).toBe(
      quizPoints({ isCorrect: true, responseTimeMs: 5000, timeLimitSec: L, pointsEnabled: true, speedBonus: true }),
    );
    if (L === 20) expect(row.points_awarded).toBe(875);
    expect(JSON.stringify(receipt)).not.toMatch(/is_correct|points_awarded/);
  });

  it("gives 0 points for a wrong answer but still stores it", () => {
    startQuizOn(q.id);
    vi.setSystemTime(T0 + 2000);
    submit(tokens[1]!, q.id, { option_ids: [wrongId(q.id)] });
    const row = rowOf(tokens[1]!, q.id);
    expect(row.is_correct).toBe(false);
    expect(row.points_awarded).toBe(0);
  });

  it("accepts an answer in the 1 second grace period (500 points) and rejects one after it", () => {
    startQuizOn(q.id);
    const L = quizLimitSec(q) * 1000;
    vi.setSystemTime(T0 + L + 900);
    submit(tokens[0]!, q.id, { option_ids: correctIds(q.id) });
    expect(rowOf(tokens[0]!, q.id).points_awarded).toBe(500);
    vi.setSystemTime(T0 + L + 1001);
    expect(errCode(() => submit(tokens[1]!, q.id, { option_ids: correctIds(q.id) }))).toBe("QUIZ_TIME_UP");
  });

  it("does not let a quiz answer be changed, but a retry of the same submission is replayed", () => {
    startQuizOn(q.id);
    vi.setSystemTime(T0 + 1000);
    submit(tokens[0]!, q.id, { option_ids: [wrongId(q.id)] }, "same-submission-1");
    expect(errCode(() => submit(tokens[0]!, q.id, { option_ids: correctIds(q.id) }))).toBe("ANSWER_LOCKED");
    expect(submit(tokens[0]!, q.id, { option_ids: [wrongId(q.id)] }, "same-submission-1").replayed).toBe(true);
    expect(rowOf(tokens[0]!, q.id).is_correct).toBe(false);
  });

  it("phones only learn the result after the timer ends", () => {
    startQuizOn(q.id);
    vi.setSystemTime(T0 + 4000);
    submit(tokens[0]!, q.id, { option_ids: correctIds(q.id) });
    expect(state(tokens[0]!).quiz_outcome).toBeNull();
    expect(JSON.stringify(state(tokens[0]!))).not.toMatch(/is_correct/);
    vi.setSystemTime(T0 + quizLimitSec(q) * 1000 + 1);
    const out = state(tokens[0]!).quiz_outcome!;
    expect(out.answered).toBe(true);
    expect(out.is_correct).toBe(true);
    expect(out.points_awarded).toBeGreaterThan(500);
    expect(out.correct_option_ids).toEqual(correctIds(q.id));
    expect(out.rank).toBe(1);
    // someone who did not answer gets 0 and a rank behind
    const none = state(tokens[5]!).quiz_outcome!;
    expect(none.answered).toBe(false);
    expect(none.points_awarded).toBe(0);
    expect(none.rank).toBeGreaterThan(1);
  });

  it("ranks players by total points across questions; equal points share a rank", () => {
    call("startSession", { params: { id: session.id } });
    const [q1, q2] = quizSelect() as [typeof q, typeof q];
    for (const [slide, at] of [
      [q1, 0],
      [q2, 100_000],
    ] as const) {
      vi.setSystemTime(T0 + at);
      control("goto_slide", slide.id);
      control("start_quiz");
      vi.setSystemTime(T0 + at + 1000);
      submit(tokens[0]!, slide.id, { option_ids: correctIds(slide.id) }); // fast on both
      submit(tokens[1]!, slide.id, { option_ids: correctIds(slide.id) }); // same time: same points
      vi.setSystemTime(T0 + at + 10_000);
      submit(tokens[2]!, slide.id, { option_ids: correctIds(slide.id) }); // slower
      submit(tokens[3]!, slide.id, { option_ids: [wrongId(slide.id)] });
    }
    vi.setSystemTime(T0 + 300_000);
    const lb = call<{ entries: { rank: number; points: number; participant_id: string }[] }>("leaderboard", {
      params: { id: session.id },
      query: { limit: 10 },
    });
    expect(lb.entries.slice(0, 3).map((e) => e.rank)).toEqual([1, 1, 3]);
    expect(lb.entries[0]!.points).toBe(lb.entries[1]!.points);
    expect(lb.entries[2]!.points).toBeLessThan(lb.entries[0]!.points);
    const score = call<{ points: number; rank: number; correct_count: number; question_count: number }>("myScore", {
      params: { id: session.id },
      participant: auth(tokens[2]!),
    });
    expect(score.rank).toBe(3);
    expect(score.correct_count).toBe(2);
    expect(score.question_count).toBeGreaterThanOrEqual(2);
    expect(score.points).toBe(lb.entries[2]!.points);
  });

  it("type answers match ignoring case and extra spaces", () => {
    const t = deckSlides(d, session.deck_id).find((s) => s.type === "quiz_type_answer")!;
    const accepted = slideOptions(d, t.id).find((o) => o.kind === "accepted_answer")!.label;
    startQuizOn(t.id);
    vi.setSystemTime(T0 + 1000);
    submit(tokens[0]!, t.id, { text: `  ${accepted.toUpperCase().split("").join("")}  ` });
    expect(rowOf(tokens[0]!, t.id).is_correct).toBe(true);
    submit(tokens[1]!, t.id, { text: "definitely not it" });
    expect(rowOf(tokens[1]!, t.id).is_correct).toBe(false);
  });
});

describe("self-paced flow", () => {
  beforeEach(() => {
    session = makeSession("feedback", "audience");
    call("startSession", { params: { id: session.id } });
  });

  it("remembers where the participant stopped, and shows every slide to them", () => {
    const slides = deckSlides(d, session.deck_id);
    const s = state(tokens[0]!);
    expect(s.slides?.length).toBe(slides.filter((x) => x.type !== "join_instructions").length);
    expect(s.last_slide_id).toBeNull();
    call("saveProgress", {
      params: { id: session.id },
      participant: auth(tokens[0]!),
      body: { last_slide_id: slides[2]!.id },
    });
    expect(state(tokens[0]!).last_slide_id).toBe(slides[2]!.id);
    expect(
      errCode(() =>
        call("saveProgress", {
          params: { id: session.id },
          participant: auth(tokens[0]!),
          body: { last_slide_id: "nope" },
        }),
      ),
    ).toBe("SLIDE_NOT_FOUND");
  });

  it("completing needs every required slide answered, then marks the person as completed", () => {
    const slides = deckSlides(d, session.deck_id);
    const required = slides.find((s) => s.type === "open_ended")!;
    // only this one is required here (the seeded template also marks the rating slide as required)
    for (const s of slides) s.settings = { ...s.settings, required: s.id === required.id };
    const finish = () =>
      call("completeSession", { params: { id: session.id }, participant: auth(tokens[0]!), body: {} });
    expect(errCode(finish)).toBe("INVALID_ANSWER");
    submit(tokens[0]!, required.id, { text: "Real examples" });
    finish();
    expect(state(tokens[0]!).completed_at).not.toBeNull();
    // the answer can still be changed after submitting while the session is open (feedback slide setting)
    submit(tokens[0]!, required.id, { text: "Real examples and practice" });
  });

  it("any slide can be answered in any order, and a closed session refuses further answers", () => {
    const all = deckSlides(d, session.deck_id);
    const text = all.find((s) => s.type === "open_ended")!; // the last question of the form
    const choice = all.find((s) => s.type === "multiple_choice")!; // an earlier one
    submit(tokens[0]!, text.id, { text: "last question first" });
    submit(tokens[0]!, choice.id, { option_ids: [slideOptions(d, choice.id)[0]!.id] });
    call("endSession", { params: { id: session.id } });
    expect(errCode(() => submit(tokens[0]!, text.id, { text: "too late" }))).toBe("SESSION_CLOSED");
  });
});
