/**
 * Identity rules (BACKEND-RULES.md §3 and §3a), tested against the mock handlers on fresh seed data:
 *  - a join-code token is the SAME participant as the WhatsApp link
 *  - shared mobile numbers: the typed name decides, otherwise a walk-in flagged "needs review"
 *  - linking a walk-in moves their answers to the registered person, audited
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { MockDb } from "./db";
import { adminHandlers } from "./handlers/admin";
import { participantHandlers } from "./handlers/participant";
import { linkWalkin, walkinHandlers } from "./handlers/walkins";
import { resolveParticipant, type Ctx } from "./http";
import { buildSeed } from "./seed";
import { uuid } from "./util";

let d: MockDb;
let ipCounter = 0;

function ctx(over: Partial<Ctx>): Ctx {
  return {
    req: new Request("http://localhost/test"),
    d,
    params: {},
    query: {},
    body: undefined,
    admin: d.admin_users[0]!,
    participant: null,
    ip: `10.1.0.${++ipCounter}`,
    baseUrl: "http://localhost:3000",
    ...over,
  };
}
const asToken = (token: string) =>
  resolveParticipant(d, new Request("http://x", { headers: { "x-participant-token": token } }));

type JoinResult = { token: string; session_id: string; first_name: string; is_walkin: boolean };
const join = (code: string, mobile: string, name: string) =>
  participantHandlers.join!(ctx({ body: { join_code: code, mobile, name } })) as JoinResult;

function program1() {
  const program = d.programs.find((p) => p.title === "Effective Communication")!;
  const quiz = d.sessions.find((s) => s.program_id === program.id && s.title === "Final Quiz")!; // walk-ins ON
  const feedback = d.sessions.find((s) => s.program_id === program.id && s.title === "Day 1 Feedback")!; // walk-ins OFF
  const enrolled = d.program_participants
    .filter((pp) => pp.program_id === program.id)
    .map((pp) => ({ pp, person: d.participants.find((p) => p.id === pp.participant_id)! }));
  return { program, quiz, feedback, enrolled };
}

beforeEach(() => {
  d = buildSeed();
});

describe("join code identity", () => {
  it("a join-code token is the same participant as their WhatsApp link, with one participation row", () => {
    const { feedback, enrolled } = program1();
    const rahul = enrolled[3]!;
    const viaLink = asToken(rahul.pp.access_token);
    const res = join(feedback.join_code, `+91 ${rahul.person.mobile}`, rahul.person.full_name);
    const viaCode = asToken(res.token);

    expect(res.token).not.toBe(rahul.pp.access_token); // a separate token...
    expect(viaCode.source).toBe("join_code");
    expect(viaCode.pp.id).toBe(viaLink.pp.id); // ...for the same enrolment
    expect(viaCode.pp.participant_id).toBe(rahul.person.id); // answers are saved under this id

    // An answer saved through the join-code token is found again from the WhatsApp link (looked up by participant id)
    d.responses.push({
      id: uuid(),
      session_id: feedback.id,
      slide_id: "s",
      participant_id: viaCode.pp.participant_id,
      answer: {},
      is_correct: null,
      points_awarded: null,
      response_time_ms: null,
      moderation_status: null,
      client_submission_id: null,
      submitted_at: "2026-12-12T10:00:00.000Z",
      updated_at: "2026-12-12T10:00:00.000Z",
    });
    expect(d.responses.filter((r) => r.participant_id === viaLink.pp.participant_id)).toHaveLength(1);

    // Joining again, then opening the link: still one participation row for this person in this session
    join(feedback.join_code, rahul.person.mobile, rahul.person.full_name);
    const rows = d.session_participations.filter(
      (sp) => sp.session_id === feedback.id && sp.participant_id === rahul.person.id,
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.join_code_used_at).not.toBeNull(); // flagged for the report
    expect(rahul.pp.join_code_used_at).not.toBeNull();
  });
});

describe("shared mobile numbers", () => {
  function shareMobile() {
    const { enrolled } = program1();
    const a = enrolled[0]!;
    const b = enrolled[1]!;
    b.person.mobile = a.person.mobile;
    b.person.full_name = `${a.person.full_name.split(" ")[0]} Deshmukh`; // same first name as A
    const c = enrolled[2]!;
    c.person.mobile = a.person.mobile; // three people on one office number
    return { a, b, c, mobile: a.person.mobile };
  }

  it("uses the typed full name to pick the right person", () => {
    const { feedback } = program1();
    const { b, mobile } = shareMobile();
    const res = join(feedback.join_code, mobile, ` ${b.person.full_name.toUpperCase()} `);
    expect(asToken(res.token).pp.id).toBe(b.pp.id);
    expect(res.is_walkin).toBe(false);
    expect(d.join_tokens.at(-1)!.match_method).toBe("mobile_and_name");
  });

  it("accepts a first name when only one of them has it", () => {
    const { feedback } = program1();
    const { c, mobile } = shareMobile();
    const res = join(feedback.join_code, mobile, c.person.full_name.split(" ")[0]!);
    expect(asToken(res.token).pp.id).toBe(c.pp.id);
  });

  it("flags an unclear join as a walk-in needing review, even with walk-ins off, and leaks no names", () => {
    const { feedback } = program1();
    const { a, b, c, mobile } = shareMobile();
    const typed = a.person.full_name.split(" ")[0]!; // A and B share this first name: unclear
    const before = d.program_participants.length;
    const res = join(feedback.join_code, mobile, typed);
    expect(feedback.allow_walkins).toBe(false);
    expect(res.is_walkin).toBe(true);
    expect(res.first_name).toBe(typed);
    const json = JSON.stringify(res);
    for (const p of [a, b, c]) expect(json).not.toContain(p.person.full_name);
    const pp = asToken(res.token).pp;
    expect(pp.needs_review).toBe(true);
    expect(pp.review_reason).toBe("shared_mobile_unclear");
    expect(d.program_participants.length).toBe(before + 1);

    // Same person joining again with the same name keeps the same walk-in enrolment
    const again = join(feedback.join_code, mobile, typed);
    expect(asToken(again.token).pp.id).toBe(pp.id);
    expect(d.program_participants.length).toBe(before + 1);
  });

  it("portal sync does not merge two people who share a number", () => {
    const { program, enrolled } = program1();
    const a = enrolled[0]!;
    const res = adminHandlers.syncProgramParticipants!(
      ctx({
        params: { id: program.id },
        body: {
          participants: [
            { registration_id: "REG-NEW-1", full_name: "Kiran Shah", mobile: a.person.mobile },
            { registration_id: a.pp.external_registration_id, full_name: a.person.full_name, mobile: a.person.mobile },
          ],
          remove_missing: false,
        },
      }),
    ) as { created: number; unchanged: number; updated: number };
    expect(res.created).toBe(1);
    const sharing = d.participants.filter((p) => p.mobile === a.person.mobile);
    expect(sharing.map((p) => p.full_name).sort()).toEqual([a.person.full_name, "Kiran Shah"].sort());
  });
});

describe("linking a flagged walk-in", () => {
  function program2() {
    const program = d.programs.find((p) => p.status === "completed")!;
    const quiz = d.sessions.find((s) => s.program_id === program.id && s.title === "Final Quiz")!;
    const flaggedPp = d.program_participants.find((pp) => pp.program_id === program.id && pp.needs_review)!;
    const flagged = d.participants.find((p) => p.id === flaggedPp.participant_id)!;
    const sharing = d.participants.filter((p) => p.mobile === flagged.mobile && p.id !== flagged.id);
    return { program, quiz, flaggedPp, flagged, sharing };
  }

  it("moves the answers to the registered person, re-points the phone, and writes the audit log", () => {
    const { program, quiz, flaggedPp, flagged, sharing } = program2();
    const real = sharing.find((p) => !d.responses.some((r) => r.participant_id === p.id && r.session_id === quiz.id))!;
    const answers = d.responses.filter((r) => r.participant_id === flagged.id).length;
    const joinToken = d.join_tokens.find((j) => j.program_participant_id === flaggedPp.id)!.token;
    expect(answers).toBeGreaterThan(0);

    const res = walkinHandlers.linkWalkin!(
      ctx({ params: { id: program.id, participantId: flagged.id }, body: { registered_participant_id: real.id } }),
    ) as { moved_responses: number; dropped_duplicate_responses: number; participant: { participant: { id: string } } };

    expect(res.moved_responses).toBe(answers);
    expect(res.dropped_duplicate_responses).toBe(0);
    expect(res.participant.participant.id).toBe(real.id);
    expect(d.responses.filter((r) => r.participant_id === flagged.id)).toHaveLength(0);
    expect(d.responses.filter((r) => r.participant_id === real.id && r.session_id === quiz.id)).toHaveLength(answers);
    expect(
      d.session_participations.filter((sp) => sp.session_id === quiz.id && sp.participant_id === real.id),
    ).toHaveLength(1);
    expect(asToken(joinToken).pp.participant_id).toBe(real.id); // their phone now continues as the registered person
    expect(flaggedPp.linked_into_id).not.toBeNull();
    expect(flaggedPp.needs_review).toBe(false);
    expect(flaggedPp.token_revoked_at).not.toBeNull();
    const log = d.audit_log.find((a) => a.action === "participant.link_walkin")!;
    expect(log.details).toMatchObject({
      walkin_participant_id: flagged.id,
      registered_participant_id: real.id,
      moved_responses: answers,
    });

    expect(() => linkWalkin(d, program.id, flagged.id, real.id, null)).toThrow(); // only once
  });

  it("keeps the registered person's own answer when both answered the same slide", () => {
    const { program, quiz } = program2();
    const walkinPp = d.program_participants.find(
      (pp) => pp.program_id === program.id && pp.enrolment_source === "walk_in" && !pp.needs_review,
    )!;
    const walkinId = walkinPp.participant_id;
    const registered = d.program_participants.find(
      (pp) =>
        pp.program_id === program.id &&
        pp.enrolment_source === "registration" &&
        d.responses.some((r) => r.participant_id === pp.participant_id && r.session_id === quiz.id),
    )!.participant_id;
    const theirOwn = d.responses
      .filter((r) => r.participant_id === registered && r.session_id === quiz.id)
      .map((r) => r.id);
    const walkinAnswers = d.responses.filter((r) => r.participant_id === walkinId).length;

    const r = linkWalkin(d, program.id, walkinId, registered, d.admin_users[0]!.id);
    expect(r.moved_responses + r.dropped_duplicate_responses).toBe(walkinAnswers);
    expect(r.dropped_duplicate_responses).toBeGreaterThan(0);
    for (const id of theirOwn) expect(d.responses.some((x) => x.id === id)).toBe(true); // own answers untouched
    const perSlide = new Map<string, number>();
    for (const x of d.responses.filter((x) => x.participant_id === registered && x.session_id === quiz.id))
      perSlide.set(x.slide_id, (perSlide.get(x.slide_id) ?? 0) + 1);
    expect([...perSlide.values()].every((n) => n === 1)).toBe(true); // still one answer per slide
  });

  it("refuses to link a registered participant or across programs", () => {
    const { program, sharing } = program2();
    expect(() => linkWalkin(d, program.id, sharing[0]!.id, sharing[1]!.id, null)).toThrow(/Only walk-ins/);
    const other = d.programs.find((p) => p.id !== program.id)!;
    const { flagged } = program2();
    expect(() => linkWalkin(d, other.id, flagged.id, sharing[0]!.id, null)).toThrow();
  });

  it("mark-reviewed keeps them as a walk-in and clears the flag", () => {
    const { program, flaggedPp, flagged } = program2();
    walkinHandlers.markReviewed!(ctx({ params: { id: program.id, participantId: flagged.id } }));
    expect(flaggedPp.needs_review).toBe(false);
    expect(flaggedPp.linked_into_id).toBeNull();
    expect(d.audit_log.some((a) => a.action === "participant.mark_reviewed")).toBe(true);
  });
});
