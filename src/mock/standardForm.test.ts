/**
 * The emailed form on Vercel: no database, so the questions come from the starter template. Checks that it is a proper
 * form (numbered 1 to 5, no demo data, nothing secret), that it is the same on every start of the server, and that only
 * the questions are served this way.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { endpoints } from "@/lib/contract/endpoints";
import type { EventFeedbackForm } from "@/lib/schemas";
import { handleMock, handleV1 } from "./router";
import { STANDARD_FORM_VERSION } from "./standardForm";

afterEach(() => vi.unstubAllEnvs());

const questionIds = (f: EventFeedbackForm) =>
  f.screens
    .flatMap((s) => [s.question_id, ...Object.values(s.statement_question_ids ?? {})])
    .filter((n): n is number => typeof n === "number");

async function formFor(eventId: string, handle = handleV1) {
  vi.stubEnv("VERCEL", "1");
  const res = await handle(
    new Request(`http://x.test/api/v1/event-feedback/${eventId}/form`),
    `/event-feedback/${eventId}/form`,
  );
  return { res, json: (await res.json()) as unknown };
}

describe("the questions of an emailed link on Vercel", () => {
  it("serves the five starter questions for any event id, numbered 1 to 5, in both API surfaces", async () => {
    for (const handle of [handleV1, handleMock]) {
      const { res, json } = await formFor("3172", handle);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toBe("no-store");
      const form = endpoints.eventFeedbackForm.response.parse(json);
      expect(form.event_id).toBe(3172);
      expect(form.screens).toHaveLength(5);
      expect(questionIds(form).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5]);
      expect(form.question_count).toBe(5);
      expect(form.published_at).toBe(STANDARD_FORM_VERSION);
    }
    expect(((await formFor("166218")).json as EventFeedbackForm).event_id).toBe(166218);
  });

  it("holds no demo data and nothing secret", async () => {
    const text = JSON.stringify((await formFor("3172")).json);
    expect(text).not.toMatch(/is_correct|speaker_notes|accepted_answers/);
    // the demo programs and people of the seed must never reach a real participant
    expect(text).not.toMatch(/Sharma|Kulkarni|Patil|Pune Auto|ClearPath|@mccia\.test/i);
    expect((JSON.parse(text) as EventFeedbackForm).event_title).toBe("MCCIA Capacity Building Program");
  });

  it("is exactly the same on every start of the server, so a phone's saved answers still fit", async () => {
    const first = JSON.stringify((await formFor("3172")).json);
    vi.resetModules();
    const again = await import("./router");
    vi.stubEnv("VERCEL", "1");
    const res = await again.handleV1(
      new Request("http://x.test/api/v1/event-feedback/3172/form"),
      "/event-feedback/3172/form",
    );
    expect(JSON.stringify(await res.json())).toBe(first);
  });

  it("serves only the questions: everything else still says the backend cannot run here", async () => {
    vi.stubEnv("VERCEL", "1");
    const other = await handleV1(new Request("http://x.test/api/v1/auth/me"), "/auth/me");
    expect(other.status).toBe(404);
    expect(JSON.stringify(await other.json())).toContain("Vercel");
    // not a number, a number that is zero, and a write to the form
    for (const [method, path] of [
      ["GET", "/event-feedback/abc/form"],
      ["GET", "/event-feedback/0/form"],
      ["POST", "/event-feedback/3172/form"],
      ["GET", "/programs/1/event-feedback"],
    ] as const) {
      const res = await handleV1(new Request(`http://x.test/api/v1${path}`, { method }), path);
      expect(res.status, `${method} ${path}`).toBe(404);
      expect(JSON.stringify(await res.json())).toContain("Vercel");
    }
  });

  it("is not available off Vercel through this shortcut (a real installation uses its own published forms)", async () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("MCCIA_MODE", "");
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "false");
    const res = await handleV1(
      new Request("http://x.test/api/v1/event-feedback/3172/form"),
      "/event-feedback/3172/form",
    );
    expect(res.status).toBe(404);
    expect(JSON.stringify(await res.json())).not.toContain("Capacity Building");
  });
});
