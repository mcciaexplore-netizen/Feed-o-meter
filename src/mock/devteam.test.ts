/**
 * The stand-in for the Development Team's APIs behaves like their spec, and our own form publishing keeps question
 * numbers stable. (These tests protect the mock; the real API is theirs.)
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { EventFeedbackForm, EventFeedbackSetup } from "@/lib/schemas";
import type { MockDb } from "./db";
import { DEMO_LINKS, devTeamSave, devTeamValidate } from "./devteam";
import { eventFeedbackHandlers } from "./handlers/eventFeedback";
import { MockError, type Ctx } from "./http";
import { buildSeed } from "./seed";
import { hashToken } from "./util";

let d: MockDb;
beforeEach(() => {
  d = buildSeed();
});

const link = (scenario: string, nth = 0) => DEMO_LINKS.filter((l) => l.scenario === scenario)[nth]!;
const body = (l: (typeof DEMO_LINKS)[number], extra: object = {}) => ({
  event_id: l.event_id,
  participant_id: l.participant_id,
  token: l.token,
  ...extra,
});
const answers = [
  { question_id: 1, answer: "Very Good" },
  { question_id: 2, answer: "Excellent" },
];

describe("API 1: validate (mock of the Development Team)", () => {
  it("accepts a good link and marks it opened", () => {
    const l = link("valid");
    const r = devTeamValidate(d, body(l));
    expect(r.status).toBe(200);
    expect(r.json).toEqual({
      success: true,
      valid: true,
      event_id: l.event_id,
      participant_id: l.participant_id,
      status: "Opened",
    });
    const row = d.devteam_feedback_participants.find((x) => x.participant_id === l.participant_id)!;
    expect(row.first_opened_at).not.toBeNull();
  });

  it("refuses a wrong token, and a token used with another participant's id (403, same message)", () => {
    const a = link("valid", 0);
    const b = link("valid", 1);
    const wrong = devTeamValidate(d, { ...body(a), token: "definitely-wrong-token" });
    const crossed = devTeamValidate(d, { ...body(a), token: b.token }); // b's token, a's ids
    const wrongEvent = devTeamValidate(d, { ...body(a), event_id: 2871 });
    for (const r of [wrong, crossed, wrongEvent]) {
      expect(r.status).toBe(403);
      expect(r.json.valid).toBe(false);
    }
    expect(wrong.json.message).toBe(crossed.json.message);
  });

  it("revoked is 403, expired is 410, completed is a 200 that says Completed", () => {
    expect(devTeamValidate(d, body(link("revoked"))).status).toBe(403);
    expect(devTeamValidate(d, body(link("expired"))).status).toBe(410);
    const done = devTeamValidate(d, body(link("completed")));
    expect(done.status).toBe(200);
    expect(done.json).toMatchObject({ success: true, valid: false, status: "Completed" });
  });

  it("rejects missing or malformed data with 400", () => {
    const l = link("valid");
    expect(devTeamValidate(d, {}).status).toBe(400);
    expect(devTeamValidate(d, { ...body(l), token: "" }).status).toBe(400);
    expect(devTeamValidate(d, { ...body(l), event_id: "abc" }).status).toBe(400);
    expect(devTeamValidate(d, null).status).toBe(400);
  });

  it("keeps only a hash of the token, like their database", () => {
    const row = d.devteam_feedback_participants[0]!;
    expect(row.access_token_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(d.devteam_feedback_participants)).not.toContain(DEMO_LINKS[0]!.token);
    expect(row.access_token_hash).toBe(hashToken(DEMO_LINKS[0]!.token));
  });
});

describe("API 2: save (mock of the Development Team)", () => {
  it("stores all answers in one request and marks the feedback Completed", () => {
    const l = link("valid");
    const r = devTeamSave(d, body(l, { responses: answers }));
    expect(r.status).toBe(200);
    expect(r.json).toMatchObject({ success: true, participant_id: l.participant_id, status: "Completed" });
    const row = d.devteam_feedback_participants.find((x) => x.participant_id === l.participant_id)!;
    expect(row.responses).toEqual(answers);
    expect(row.status).toBe("Completed");
    expect(row.completed_at).not.toBeNull();
  });

  it("prevents a second submission", () => {
    const l = link("valid");
    expect(devTeamSave(d, body(l, { responses: answers })).status).toBe(200);
    const again = devTeamSave(d, body(l, { responses: [{ question_id: 1, answer: "Changed my mind" }] }));
    expect(again.status).toBe(409);
    expect(again.json).toMatchObject({ success: false, status: "Completed" });
    expect(d.devteam_feedback_participants.find((x) => x.participant_id === l.participant_id)!.responses).toEqual(
      answers,
    );
    // and the validate API now shows the already-submitted state
    expect(devTeamValidate(d, body(l)).json).toMatchObject({ valid: false, status: "Completed" });
  });

  it("needs a non-empty responses list of { question_id, answer }", () => {
    const l = link("valid");
    expect(devTeamSave(d, body(l)).status).toBe(400);
    expect(devTeamSave(d, body(l, { responses: [] })).status).toBe(400);
    expect(devTeamSave(d, body(l, { responses: [{ question_id: "one", answer: "x" }] })).status).toBe(400);
    expect(devTeamSave(d, body(l, { responses: [{ question_id: 1, answer: "" }] })).status).toBe(400);
    expect(d.devteam_feedback_participants.find((x) => x.participant_id === l.participant_id)!.status).not.toBe(
      "Completed",
    );
  });

  it("checks the token, revocation and expiry again when saving", () => {
    expect(devTeamSave(d, { ...body(link("valid"), { responses: answers }), token: "wrong-token-value" }).status).toBe(
      403,
    );
    expect(devTeamSave(d, body(link("revoked"), { responses: answers })).status).toBe(403);
    expect(devTeamSave(d, body(link("expired"), { responses: answers })).status).toBe(410);
  });
});

describe("our own feedback form (questions we manage)", () => {
  const admin = () => d.admin_users[0]!;
  const ctx = (over: Partial<Ctx>): Ctx => ({
    req: new Request("http://localhost/t"),
    d,
    params: {},
    query: {},
    body: undefined,
    admin: admin(),
    participant: null,
    ip: "10.5.0.1",
    baseUrl: "http://localhost:3000",
    ...over,
  });
  const call = <T>(name: keyof typeof eventFeedbackHandlers, over: Partial<Ctx>) =>
    eventFeedbackHandlers[name]!(ctx(over)) as T;
  const code = (fn: () => unknown) => {
    try {
      fn();
    } catch (e) {
      if (e instanceof MockError) return e.code;
      throw e;
    }
    return "no error";
  };
  const tpl = () => d.decks.find((x) => x.is_template && x.template_category === "feedback")!;
  const program = () => d.programs.find((p) => p.external_program_id === "2868")!;
  const publish = (programId: string, deckId: string) =>
    call<EventFeedbackSetup>("publishEventFeedback", { params: { id: programId }, body: { template_deck_id: deckId } });

  it("the seed has a numbered form for each event, and it is public by event id", () => {
    const form = call<EventFeedbackForm>("eventFeedbackForm", { params: { eventId: "2868" } });
    expect(form.event_id).toBe(2868);
    expect(form.screens.length).toBeGreaterThan(4);
    // nothing secret in it: no correct answers, no speaker notes
    expect(JSON.stringify(form)).not.toMatch(/is_correct|speaker_notes/);
    expect(code(() => call("eventFeedbackForm", { params: { eventId: "999999" } }))).toBe("NOT_FOUND");
    expect(code(() => call("eventFeedbackForm", { params: { eventId: "abc" } }))).toBe("NOT_FOUND");
  });

  it("publishing again keeps the numbers of questions that are still there", () => {
    const before = call<EventFeedbackSetup>("getEventFeedback", { params: { id: program().id } }).form!;
    const after = publish(program().id, tpl().id).form!;
    expect(after.screens.map((s) => [s.screen_id, s.question_id, s.statement_question_ids])).toEqual(
      before.screens.map((s) => [s.screen_id, s.question_id, s.statement_question_ids]),
    );
  });

  it("a number is never reused after its question is removed", () => {
    const ids = (f: EventFeedbackForm) =>
      f.screens
        .flatMap((s) => [s.question_id, ...Object.values(s.statement_question_ids ?? {})])
        .filter(Boolean) as number[];
    const first = call<EventFeedbackSetup>("getEventFeedback", { params: { id: program().id } }).form!;
    const highest = Math.max(...ids(first));
    // take the last question out of the template, publish, then add a new question and publish again
    const slides = d.slides.filter((s) => s.deck_id === tpl().id).sort((a, b) => a.position - b.position);
    const last = slides
      .filter((s) => ["multiple_choice", "word_cloud", "open_ended", "scales"].includes(s.type))
      .at(-1)!;
    const lastType = last.type;
    last.type = "heading"; // no longer a question
    const trimmed = publish(program().id, tpl().id).form!;
    expect(ids(trimmed)).not.toContain(highest);
    last.type = lastType;
    const restored = publish(program().id, tpl().id).form!;
    // the question is back, but it must NOT get the old number (the Development Team may hold answers for it)
    expect(Math.min(...ids(restored).filter((n) => !ids(first).includes(n)))).toBeGreaterThan(highest);
  });

  it("needs a numeric event id, and one form per event id", () => {
    const p2 = d.programs.find((p) => p.external_program_id === "2871")!;
    p2.external_program_id = "CBP-2026-104";
    expect(code(() => publish(p2.id, tpl().id))).toBe("VALIDATION_ERROR");
    p2.external_program_id = "2868"; // same event id as the other program
    expect(code(() => publish(p2.id, tpl().id))).toBe("CONFLICT");
  });

  it("will not publish a template with no questions", () => {
    const quiz = d.decks.find((x) => x.is_template && x.template_category === "quiz")!;
    expect(code(() => publish(program().id, quiz.id))).toBe("VALIDATION_ERROR");
  });
});
