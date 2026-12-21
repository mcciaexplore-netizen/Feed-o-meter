/**
 * The Development Team integration (MCCIA_Feedback_Integration): how replies are judged and how answers become the
 * `responses` array. The rule from the spec: never assume a request worked just because it was sent. Look at the HTTP
 * status AND the JSON body.
 */
import { describe, expect, it } from "vitest";
import type { EventFeedbackForm } from "@/lib/schemas";
import { buildEventForm } from "@/mock/eventForm";
import { buildSeed } from "@/mock/seed";
import { mapSave, mapValidate } from "@/lib/api/devteam";
import { buildResponses } from "./responses";

const reply = (status: number, json: Record<string, unknown> | null) => ({ status, json });

describe("API 1: validate", () => {
  it("opens the form only for 200 + success + valid", () => {
    expect(
      mapValidate(reply(200, { success: true, valid: true, event_id: 2868, participant_id: 101, status: "Opened" })),
    ).toEqual({
      kind: "valid",
      status: "Opened",
    });
  });

  it("an already submitted form never shows the questions", () => {
    const body = { success: true, valid: false, status: "Completed", message: "Feedback has already been submitted." };
    expect(mapValidate(reply(200, body)).kind).toBe("completed");
    // even if a server wrongly says valid, Completed wins
    expect(mapValidate(reply(200, { success: true, valid: true, status: "Completed" })).kind).toBe("completed");
  });

  it("does not assume success: an empty or odd 200 is not a valid link", () => {
    expect(mapValidate(reply(200, null)).kind).toBe("invalid");
    expect(mapValidate(reply(200, {})).kind).toBe("invalid");
    expect(mapValidate(reply(200, { success: false, valid: true })).kind).toBe("invalid");
    expect(mapValidate(reply(200, { success: true, valid: false, message: "Nope" }))).toEqual({
      kind: "invalid",
      message: "Nope",
    });
  });

  it("maps the error table of the spec", () => {
    expect(mapValidate(reply(400, { message: "event_id is required" }))).toEqual({
      kind: "bad_request",
      message: "event_id is required",
    });
    expect(mapValidate(reply(403, { message: "revoked" })).kind).toBe("invalid");
    expect(mapValidate(reply(410, { message: "expired" })).kind).toBe("expired");
    expect(mapValidate(reply(500, null)).kind).toBe("error");
    expect(mapValidate(reply(404, null)).kind).toBe("error");
  });

  it("a service that cannot be reached is a retryable connection problem", () => {
    for (const status of [502, 503, 504]) expect(mapValidate(reply(status, { success: false })).kind).toBe("network");
  });
});

describe("API 2: save", () => {
  it("success needs the 200 AND success = true", () => {
    expect(mapSave(reply(200, { success: true, message: "ok", participant_id: 101, status: "Completed" })).kind).toBe(
      "saved",
    );
    expect(mapSave(reply(200, { success: false, message: "Could not save" }))).toEqual({
      kind: "error",
      message: "Could not save",
    });
    expect(mapSave(reply(200, null)).kind).toBe("error");
    expect(mapSave(reply(200, {})).kind).toBe("error");
    expect(mapSave(reply(201, { success: true })).kind).toBe("error"); // not the 200 the spec promises
  });

  it("a second submission is shown as already submitted, never as a new success", () => {
    expect(mapSave(reply(409, { success: false, status: "Completed", message: "Already submitted" })).kind).toBe(
      "completed",
    );
    expect(mapSave(reply(200, { success: false, status: "Completed" })).kind).toBe("completed");
  });

  it("maps the error table of the spec", () => {
    expect(mapSave(reply(400, { message: "responses must not be empty" })).kind).toBe("bad_request");
    expect(mapSave(reply(403, {})).kind).toBe("invalid");
    expect(mapSave(reply(410, {})).kind).toBe("expired");
    expect(mapSave(reply(500, {})).kind).toBe("error");
    expect(mapSave(reply(503, {})).kind).toBe("network");
  });
});

describe("the responses array", () => {
  const d = buildSeed();
  const program = d.programs.find((p) => p.external_program_id === "2868")!;
  const deck = d.decks.find((x) => x.is_template && x.template_category === "feedback")!;
  const form: EventFeedbackForm = buildEventForm(d, program, deck, 2868);

  const screen = (type: string) => form.screens.find((s) => s.slide.type === type)!;

  it("gives every question a different number, starting at 1", () => {
    const all = form.screens
      .flatMap((s) => [s.question_id, ...Object.values(s.statement_question_ids ?? {})])
      .filter(Boolean);
    expect(new Set(all).size).toBe(all.length);
    expect(Math.min(...(all as number[]))).toBe(1);
    expect(form.question_count).toBe(all.length);
  });

  it("a rating slide sends one answer per statement, as the rating", () => {
    const s = screen("scales");
    const ratings = Object.fromEntries(s.slide.options.map((o, i) => [o.id, (i % 5) + 1]));
    const out = buildResponses(form, { [s.screen_id]: { ratings } });
    expect(out.length).toBe(s.slide.options.length);
    for (const item of out) {
      expect(Number.isInteger(item.question_id)).toBe(true);
      expect(item.answer).toMatch(/^[1-5]$/);
    }
    expect(new Set(out.map((x) => x.question_id)).size).toBe(out.length);
  });

  it("text and choice answers become readable strings, and empty questions are left out", () => {
    const text = form.screens.find((s) => s.slide.type === "open_ended")!;
    const mc = screen("multiple_choice");
    const picked = mc.slide.options.slice(0, 2).map((o) => o.id);
    const out = buildResponses(form, {
      [text.screen_id]: { text: "Real examples" },
      [mc.screen_id]: { option_ids: picked },
    });
    expect(out).toHaveLength(2);
    expect(out).toContainEqual({
      question_id: text.question_id,
      question: text.slide.title.trim() || text.slide.type,
      answer: "Real examples",
    });
    expect(out).toContainEqual({
      question_id: mc.question_id,
      question: mc.slide.title.trim() || mc.slide.type,
      answer: mc.slide.options
        .slice(0, 2)
        .map((o) => o.label)
        .join("; "),
    });
    expect(buildResponses(form, {})).toEqual([]);
  });

  it("every item has the shape the API wants: an integer question_id and a non-empty string answer", () => {
    const answers = Object.fromEntries(
      form.screens.map((s) => {
        switch (s.slide.type) {
          case "scales":
            return [s.screen_id, { ratings: Object.fromEntries(s.slide.options.map((o) => [o.id, 4])) }];
          case "multiple_choice":
            return [s.screen_id, { option_ids: [s.slide.options[0]!.id] }];
          case "word_cloud":
            return [s.screen_id, { words: ["Practical"] }];
          default:
            return [s.screen_id, { text: "Good" }];
        }
      }),
    );
    const out = buildResponses(form, answers);
    expect(out).toHaveLength(form.question_count); // every question answered, one item each
    for (const item of out) {
      expect(Number.isInteger(item.question_id) && item.question_id > 0).toBe(true);
      expect(typeof item.question === "string" && item.question.length > 0).toBe(true);
      expect(typeof item.answer === "string" && item.answer.length > 0).toBe(true);
    }
  });

  it("every item carries the text of its question, so the answer can be read on its own", () => {
    const s = screen("scales");
    const statements = s.slide.options.filter((o) => o.kind === "statement");
    const ratings = Object.fromEntries(s.slide.options.map((o) => [o.id, 3]));
    const out = buildResponses(form, { [s.screen_id]: { ratings } });
    const title = s.slide.title.trim() || s.slide.type;
    // a rating slide names each statement; with a single statement the title is the question
    for (const o of statements)
      expect(out.find((x) => x.question_id === s.statement_question_ids![o.id])?.question).toBe(
        statements.length > 1 ? `${title}: ${o.label}` : title,
      );
  });
});
