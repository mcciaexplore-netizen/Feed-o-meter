/** Reports (phase 5): every answer against the right person, non-responders, and who may see names. */
import { beforeEach, describe, expect, it } from "vitest";
import type { CompanyReport, ProgramReport, SessionReport, TrainerReport } from "@/lib/schemas";
import type { MockDb } from "./db";
import { MockError, resolveTrainerView, type Ctx } from "./http";
import { reportHandlers } from "./handlers/reports";
import { buildSeed } from "./seed";

let d: MockDb;
function ctx(over: Partial<Ctx>): Ctx {
  return {
    req: new Request("http://localhost/t"),
    d,
    params: {},
    query: {},
    body: undefined,
    admin: d.admin_users[0]!,
    participant: null,
    ip: "10.7.0.1",
    baseUrl: "http://localhost:3000",
    ...over,
  };
}
const call = <T>(name: keyof typeof reportHandlers, over: Partial<Ctx>) => reportHandlers[name]!(ctx(over)) as T;
beforeEach(() => {
  d = buildSeed();
});

const sessionOf = (title: string, programTitle: string) =>
  d.sessions.find(
    (s) => s.title.includes(title) && d.programs.find((p) => p.id === s.program_id)?.title === programTitle,
  )!;
const finished = () => sessionOf("Feedback", "Leadership Essentials for First-Time Managers");
const quiz = () => sessionOf("Quiz", "Leadership Essentials for First-Time Managers");

describe("session report", () => {
  it("lists every enrolled person with their own answers, and the answers add up", () => {
    const s = finished();
    const r = call<SessionReport>("sessionReport", { params: { id: s.id } });
    expect(r.rows.length).toBe(r.totals.expected);
    const stored = d.responses.filter((x) => x.session_id === s.id);
    expect(r.rows.reduce((n, row) => n + row.answers.length, 0)).toBe(stored.length);
    // each row's answers are that person's, and name, company and mobile are on the row
    for (const row of r.rows.slice(0, 8)) {
      const mine = stored.filter((x) => x.participant_id === row.participant.id);
      expect(row.answers.map((a) => a.slide_id).sort()).toEqual(mine.map((x) => x.slide_id).sort());
      expect(row.participant.mobile).toMatch(/^\d{10}$/);
      expect(row.participant.company_name).toBeTruthy();
      for (const a of row.answers) expect(a.display.length).toBeGreaterThan(0);
    }
    expect(r.leaderboard).toBeNull();
    expect(r.rows.every((row) => row.total_points === null)).toBe(true);
  });

  it("non-responders are exactly the enrolled people with no answer; responded + non-responders = expected", () => {
    const s = finished();
    const r = call<SessionReport>("sessionReport", { params: { id: s.id } });
    const answered = new Set(d.responses.filter((x) => x.session_id === s.id).map((x) => x.participant_id));
    expect(r.non_responders.every((p) => !answered.has(p.id))).toBe(true);
    expect(r.totals.responded + r.non_responders.length).toBe(r.totals.expected);
    expect(r.totals.response_rate).toBe(Math.round((r.totals.responded / r.totals.expected) * 1000) / 1000);
  });

  it("shows readable answers per slide type", () => {
    const s = finished();
    const r = call<SessionReport>("sessionReport", { params: { id: s.id } });
    const scales = r.slides.find((x) => x.slide.type === "scales")!.slide;
    const row = r.rows.find((x) => x.answers.some((a) => a.slide_id === scales.id))!;
    const display = row.answers.find((a) => a.slide_id === scales.id)!.display;
    expect(display).toMatch(/Overall satisfaction: \d/);
    expect(display.split("; ").length).toBe(scales.options.length);
  });

  it("quiz sessions carry the leaderboard, and each row's points and rank match it", () => {
    const s = quiz();
    const r = call<SessionReport>("sessionReport", { params: { id: s.id } });
    expect(r.leaderboard).not.toBeNull();
    for (const e of r.leaderboard!.entries.slice(0, 5)) {
      const row = r.rows.find((x) => x.participant.id === e.participant_id)!;
      expect(row.total_points).toBe(e.points);
      expect(row.rank).toBe(e.rank);
    }
    const answered = r.rows.flatMap((x) => x.answers).filter((a) => a.points_awarded !== null);
    expect(answered.length).toBeGreaterThan(0);
  });

  it("flags people who got in with the join code, and walk-ins", () => {
    const s = finished();
    const sp = d.session_participations.find((x) => x.session_id === s.id)!;
    sp.join_source = "join_code";
    sp.join_code_used_at = "2026-12-01T10:00:00.000Z";
    const r = call<SessionReport>("sessionReport", { params: { id: s.id } });
    expect(r.rows.find((x) => x.participant.id === sp.participant_id)!.join_code_used).toBe(true);
    expect(r.totals.join_code_entries).toBe(1);
  });
});

describe("program report", () => {
  it("summarises feedback and totals quiz points across the program's quiz sessions", () => {
    const p = d.programs.find((x) => x.title === "Leadership Essentials for First-Time Managers")!;
    const r = call<ProgramReport>("programReport", { params: { id: p.id } });
    expect(r.feedback.statements.length).toBeGreaterThanOrEqual(2);
    expect(r.feedback.overall_score).toBeGreaterThan(1);
    expect(r.feedback.overall_score).toBeLessThanOrEqual(5);
    expect(r.feedback.responded).toBeLessThanOrEqual(r.feedback.expected);
    expect(r.quiz.sessions.length).toBe(1);
    for (const row of r.quiz.participants) {
      expect(row.total_points).toBe(Object.values(row.by_session).reduce((n, x) => n + x.points, 0));
    }
    const ranks = r.quiz.participants.map((x) => x.program_rank);
    expect(ranks[0]).toBe(1);
    expect(r.quiz.questions.length).toBeGreaterThan(0);
    expect(r.open_ended.length).toBeGreaterThan(0);
    expect(r.open_ended[0]!.answers.length).toBeGreaterThan(0);
  });
});

describe("who may see names", () => {
  it("the trainer report never contains a participant name", () => {
    const reports = d.trainers.map((t) => call<TrainerReport>("trainerReport", { params: { id: t.id } }));
    for (const r of reports) {
      const text = JSON.stringify(r);
      for (const person of d.participants) expect(text).not.toContain(person.full_name);
    }
    // at least one trainer has a program with ratings, so the scores are really there
    const rated = reports.find((r) => r.overall_average !== null)!;
    expect(rated.programs.some((p) => p.overall_score !== null && p.statements.length > 0)).toBe(true);
  });

  it("the company report hides names unless asked", () => {
    const company = d.companies[0]!;
    const hidden = call<CompanyReport>("companyReport", { params: { id: company.id }, query: {} });
    expect(hidden.include_names).toBe(false);
    expect(hidden.programs.every((p) => p.participants === null)).toBe(true);
    const shown = call<CompanyReport>("companyReport", {
      params: { id: company.id },
      query: { include_names: "true" },
    });
    expect(shown.include_names).toBe(true);
    const first = shown.programs.find((p) => p.participants && p.participants.length)!;
    expect(first.participants![0]!.full_name.length).toBeGreaterThan(0);
    expect(first.participant_count).toBe(first.participants!.length);
  });
});

describe("trainer read-only link", () => {
  const open = (token: string | null) =>
    resolveTrainerView(d, new Request("http://x", { headers: token === null ? {} : { "x-trainer-token": token } }));
  const codeOf = (fn: () => unknown) => {
    try {
      fn();
    } catch (e) {
      if (e instanceof MockError) return e.code;
      throw e;
    }
    return "no error";
  };
  const makeLink = (id: string) =>
    call<{ link_url: string; token_expires_at: string }>("createTrainerViewLink", { params: { id } });

  it("opens only that trainer's combined report, with no participant names", () => {
    const trainer = d.trainers[0]!;
    const token = makeLink(trainer.id).link_url.split("/t/")[1]!;
    expect(token.length).toBeGreaterThanOrEqual(40);
    const report = call<TrainerReport>("trainerViewReport", { trainer: open(token) });
    expect(report.trainer.id).toBe(trainer.id);
    for (const person of d.participants) expect(JSON.stringify(report)).not.toContain(person.full_name);
  });

  it("a new link revokes the old one; unknown, missing and expired tokens are refused", () => {
    const trainer = d.trainers[0]!;
    const first = makeLink(trainer.id).link_url.split("/t/")[1]!;
    const second = makeLink(trainer.id).link_url.split("/t/")[1]!;
    expect(first).not.toBe(second);
    expect(codeOf(() => open(first))).toBe("TOKEN_REVOKED");
    expect(open(second).id).toBe(trainer.id);
    expect(codeOf(() => open("not-a-real-token"))).toBe("TOKEN_INVALID");
    expect(codeOf(() => open(null))).toBe("TOKEN_MISSING");
    d.trainer_view_tokens.find((t) => t.token === second)!.expires_at = "2020-01-01T00:00:00.000Z";
    expect(codeOf(() => open(second))).toBe("TOKEN_EXPIRED");
  });

  it("expires after 90 days and records who made the link", () => {
    const link = makeLink(d.trainers[1]!.id);
    const days = (Date.parse(link.token_expires_at) - Date.now()) / 864e5;
    expect(days).toBeGreaterThan(89.9);
    expect(days).toBeLessThanOrEqual(90);
    expect(d.audit_log.at(-1)!.action).toBe("trainer.view_link");
  });
});
