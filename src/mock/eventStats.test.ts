/** The live counter for the main screen: counting, what the screen shows, and reset. Also: the feedback template in the programs table. */
import { beforeEach, describe, expect, it } from "vitest";
import { endpoints } from "@/lib/contract/endpoints";
import { Program, type EventFeedbackForm, type EventScreen } from "@/lib/schemas";
import type { MockDb } from "./db";
import { eventScreen, recordEventSubmission } from "./eventStats";
import { eventFeedbackHandlers } from "./handlers/eventFeedback";
import { MockError, type Ctx } from "./http";
import { buildSeed } from "./seed";
import { toProgram } from "./views";

let d: MockDb;
beforeEach(() => {
  d = buildSeed();
});

const form = () => d.event_feedback_forms.find((f) => f.event_id === 2868)!;
const ids = (f: EventFeedbackForm) =>
  f.screens
    .flatMap((s) => [s.question_id, ...Object.values(s.statement_question_ids ?? {})])
    .filter((n): n is number => typeof n === "number");

const ctx = (over: Partial<Ctx>): Ctx => ({
  req: new Request("http://localhost/t"),
  d,
  params: {},
  query: {},
  body: undefined,
  admin: d.admin_users[0]!,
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

describe("counting", () => {
  it("starts at zero, with every question of the published form listed in order", () => {
    const s = eventScreen(d, 2868);
    expect(s).toMatchObject({ event_id: 2868, total: 0, last_submission_at: null });
    expect(s.questions.map((q) => q.question_id)).toEqual([...ids(form())].sort((a, b) => a - b));
    expect(s.questions.every((q) => q.count === 0 && q.label.length > 0)).toBe(true);
    expect(s.event_title).toBe(d.programs.find((p) => p.external_program_id === "2868")!.title);
  });

  it("goes up by one for each feedback, and by one for each question that feedback answered", () => {
    const all = ids(form());
    recordEventSubmission(d, 2868, all);
    recordEventSubmission(d, 2868, all.slice(0, 2)); // someone who skipped the optional questions
    recordEventSubmission(d, 2868, [all[0]!, all[0]!]); // a question is counted once per feedback
    const s = eventScreen(d, 2868);
    expect(s.total).toBe(3);
    const count = (id: number) => s.questions.find((q) => q.question_id === id)!.count;
    expect(count(all[0]!)).toBe(3);
    expect(count(all[1]!)).toBe(2);
    expect(count(all.at(-1)!)).toBe(1);
    expect(s.last_submission_at).not.toBeNull();
  });

  it("keeps events apart", () => {
    recordEventSubmission(d, 2868, [1]);
    recordEventSubmission(d, 2871, [1]);
    recordEventSubmission(d, 2871, [1]);
    expect(eventScreen(d, 2868).total).toBe(1);
    expect(eventScreen(d, 2871).total).toBe(2);
  });

  it("works for an event with no program and no published form, naming the questions by number", () => {
    recordEventSubmission(d, 999999, [1, 2]);
    const s = eventScreen(d, 999999);
    expect(s.event_title).toBe("MCCIA event 999999");
    expect(s.questions).toEqual([
      { question_id: 1, label: "Question 1", count: 1 },
      { question_id: 2, label: "Question 2", count: 1 },
    ]);
  });

  it("a number that is counted but no longer in the form still shows", () => {
    recordEventSubmission(d, 2868, [99]);
    expect(eventScreen(d, 2868).questions.at(-1)).toEqual({ question_id: 99, label: "Question 99", count: 1 });
  });

  it("keeps only numbers: no answers, no names, no tokens", () => {
    recordEventSubmission(d, 2868, ids(form()));
    expect(Object.keys(d.event_feedback_stats[0]!).sort()).toEqual(
      ["event_id", "last_submission_at", "per_question", "total", "updated_at"].sort(),
    );
  });

  it("copes with a running test server that started before this feature existed (no list yet)", () => {
    (d as unknown as { event_feedback_stats?: unknown }).event_feedback_stats = undefined;
    expect(eventScreen(d, 2868).total).toBe(0);
    recordEventSubmission(d, 2868, [1]);
    expect(eventScreen(d, 2868).total).toBe(1);
  });
});

describe("the endpoints", () => {
  it("answer in the shapes of the contract", () => {
    recordEventSubmission(d, 2868, ids(form()));
    const params = { eventId: "2868" };
    const got = call<EventScreen>("eventScreen", { params });
    expect(endpoints.eventScreen.response.safeParse(got).success).toBe(true);
    expect(got.total).toBe(1);
    expect(got).not.toHaveProperty("mode"); // there is no choice of view: the main screen always shows the count
    expect("setEventScreenMode" in endpoints).toBe(false);
  });

  it("only accept an event id that is a number above zero", () => {
    for (const bad of ["abc", "0", "-3", "12.5", "", "9999999999999"])
      expect(
        code(() => call("eventScreen", { params: { eventId: bad } })),
        bad,
      ).toBe("NOT_FOUND");
  });

  it("reset puts the count back to zero and is written in the history", () => {
    recordEventSubmission(d, 2868, ids(form()));
    recordEventSubmission(d, 2868, ids(form()));
    const after = call<EventScreen>("resetEventScreen", { params: { eventId: "2868" } });
    expect(after).toMatchObject({ total: 0, last_submission_at: null });
    expect(after.questions.every((q) => q.count === 0)).toBe(true);
    const line = d.audit_log.find((a) => a.action === "event_screen.reset")!;
    expect(line.details).toMatchObject({ event_id: 2868, counted_before: 2 });
  });

  it("who may do what: everyone signed in sees the numbers, only managers reset", () => {
    expect(endpoints.eventScreen.roles).toEqual(["super_admin", "admin", "presenter"]);
    expect(endpoints.resetEventScreen.roles).toEqual(["super_admin", "admin"]);
    expect(endpoints.eventScreen.auth).toBe("admin"); // the screen needs a sign-in
  });
});

describe("the feedback template shown in the programs table", () => {
  it("names the template and the number of questions, and is null until a form is published", () => {
    const program = d.programs.find((p) => p.external_program_id === "2868")!;
    const f = form();
    const shown = toProgram(d, program);
    expect(shown.feedback_form).toEqual({
      title: f.title,
      question_count: f.question_count,
      source_deck_id: f.source_deck_id,
    });
    expect(Program.safeParse(shown).success).toBe(true);
    d.event_feedback_forms = d.event_feedback_forms.filter((x) => x.program_id !== program.id);
    const bare = toProgram(d, program);
    expect(bare.feedback_form).toBeNull();
    expect(Program.safeParse(bare).success).toBe(true);
  });
});
