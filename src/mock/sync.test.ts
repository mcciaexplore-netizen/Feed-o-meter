/**
 * Who is who when a list of participants arrives (portal sync, manual add, Excel import).
 * Decision from the handover: a mobile number is never unique, so it is never used on its own to say two records are
 * the same person, and a registration_id is a group label, not a person.
 */
import { beforeEach, describe, expect, it } from "vitest";
import type { MockDb } from "./db";
import { adminHandlers } from "./handlers/admin";
import { participantHandlers } from "./handlers/participant";
import { MockError, clearRateLimits, resolveParticipant, type Ctx } from "./http";
import { buildSeed } from "./seed";

let d: MockDb;
let n = 0;
const ctx = (over: Partial<Ctx>): Ctx => ({
  req: new Request("http://localhost/t"),
  d,
  params: {},
  query: {},
  body: undefined,
  admin: d.admin_users[0]!,
  participant: null,
  ip: `10.4.0.${++n}`,
  baseUrl: "http://localhost:3000",
  ...over,
});

interface Row {
  registration_id?: string | null;
  external_participant_id?: string | null;
  full_name: string;
  mobile: string;
  email?: string | null;
}
type Sync = {
  created: number;
  updated: number;
  unchanged: number;
  removed: number;
  errors: { index: number; code: string }[];
};
const sync = (programId: string, participants: Row[], remove_missing = false) =>
  adminHandlers.syncProgramParticipants!(
    ctx({ params: { id: programId }, body: { participants, remove_missing } }),
  ) as Sync;

beforeEach(() => {
  d = buildSeed();
});
const program = () => d.programs.find((p) => p.title === "Effective Communication")!;
const peopleCount = () => d.participants.length;
const enrolled = (programId: string) =>
  d.program_participants.filter((pp) => pp.program_id === programId && !pp.token_revoked_at);

describe("a mobile number never merges two people", () => {
  it("two different names on one office number are two people", () => {
    const before = peopleCount();
    const r = sync(program().id, [
      { full_name: "Mohan Rane", mobile: "98 220 00001" },
      { full_name: "Meera Kulkarni", mobile: "9822000001" },
    ]);
    expect(r.created).toBe(2);
    expect(peopleCount()).toBe(before + 2);
    const a = d.participants.find((p) => p.full_name === "Mohan Rane")!;
    const b = d.participants.find((p) => p.full_name === "Meera Kulkarni")!;
    expect(a.id).not.toBe(b.id);
    expect(a.mobile).toBe(b.mobile);
  });

  it("a person who shares a number with someone already in another program is still their own record", () => {
    const other = d.participants.find((p) => !enrolled(program().id).some((e) => e.participant_id === p.id))!;
    const before = peopleCount();
    sync(program().id, [{ full_name: "Someone New", mobile: other.mobile }]);
    expect(peopleCount()).toBe(before + 1);
    expect(d.participants.find((p) => p.id === other.id)!.full_name).toBe(other.full_name); // not renamed
  });

  it("twelve people on one number all stay separate", () => {
    const names = Array.from({ length: 12 }, (_, i) => `Staff Member ${String.fromCharCode(65 + i)}`);
    const before = enrolled(program().id).length;
    const r = sync(
      program().id,
      names.map((full_name) => ({ full_name, mobile: "9822012345", registration_id: "REG-OFFICE" })),
    );
    expect(r.created).toBe(12);
    expect(enrolled(program().id).length).toBe(before + 12);
    expect(new Set(names.map((nm) => d.participants.find((p) => p.full_name === nm)!.id)).size).toBe(12);
  });
});

describe("registration_id is a group label", () => {
  it("one registration with several people keeps them all, and shows the same group id on each", () => {
    const r = sync(program().id, [
      { registration_id: "REG-GROUP-9", full_name: "Anil Shah", mobile: "9822000010" },
      { registration_id: "REG-GROUP-9", full_name: "Bhavna Shah", mobile: "9822000011" },
      { registration_id: "REG-GROUP-9", full_name: "Chetan Shah", mobile: "9822000012" },
    ]);
    expect(r.created).toBe(3);
    const group = d.program_participants.filter((pp) => pp.external_registration_id === "REG-GROUP-9");
    expect(group.length).toBe(3);
    expect(new Set(group.map((pp) => pp.participant_id)).size).toBe(3);
  });

  it("people can be added without any registration_id", () => {
    const r = sync(program().id, [{ full_name: "Walk Up", mobile: "9822000020" }]);
    expect(r.created).toBe(1);
    const pp = enrolled(program().id).find(
      (e) => d.participants.find((p) => p.id === e.participant_id)!.full_name === "Walk Up",
    )!;
    expect(pp.external_registration_id).toBeNull();
  });
});

describe("listing the same people again", () => {
  const list: Row[] = [
    { full_name: "Pooja Kale", mobile: "9822000030", email: "pooja@example.test" },
    { full_name: "Rohit Gokhale", mobile: "9822000031" },
  ];

  it("pushing or importing the same list twice makes no duplicates", () => {
    expect(sync(program().id, list).created).toBe(2);
    const people = peopleCount();
    const second = sync(program().id, list);
    expect(second).toMatchObject({ created: 0, unchanged: 2 });
    expect(peopleCount()).toBe(people);
  });

  it("a changed detail on a re-listed person is an update, not a new person", () => {
    sync(program().id, list);
    const people = peopleCount();
    const r = sync(program().id, [{ ...list[0]!, email: "pooja.kale@example.test" }]);
    expect(r.updated).toBe(1);
    expect(peopleCount()).toBe(people);
    expect(d.participants.find((p) => p.full_name === "Pooja Kale")!.email).toBe("pooja.kale@example.test");
  });

  it("a bad mobile number is reported for its row and does not stop the others", () => {
    const r = sync(program().id, [
      { full_name: "Good One", mobile: "9822000040" },
      { full_name: "Bad One", mobile: "12345" },
    ]);
    expect(r.created).toBe(1);
    expect(r.errors).toEqual([expect.objectContaining({ index: 1, code: "MOBILE_INVALID" })]);
  });
});

describe("the portal's per-person id", () => {
  it("recognises the same person again, even after the number or the spelling changed", () => {
    sync(program().id, [{ external_participant_id: "P-7001", full_name: "Kiran Joshi", mobile: "9822000050" }]);
    const people = peopleCount();
    const r = sync(program().id, [
      { external_participant_id: "P-7001", full_name: "Kiran S. Joshi", mobile: "9822000051" },
    ]);
    expect(r.updated).toBe(1);
    expect(peopleCount()).toBe(people);
    expect(d.participants.find((p) => p.external_participant_id === "P-7001")).toMatchObject({
      full_name: "Kiran S. Joshi",
      mobile: "9822000051",
    });
  });

  it("is the same person in another program", () => {
    sync(program().id, [{ external_participant_id: "P-7002", full_name: "Leena Pawar", mobile: "9822000060" }]);
    const other = d.programs.find((p) => p.id !== program().id)!;
    const before = peopleCount();
    const r = sync(other.id, [{ external_participant_id: "P-7002", full_name: "Leena Pawar", mobile: "9822000060" }]);
    expect(r.created).toBe(1); // a new enrolment...
    expect(peopleCount()).toBe(before); // ...for the same person
  });
});

describe("join code with many people on one number", () => {
  it("each person is found by the name they type, even with twelve on one number", () => {
    const names = Array.from({ length: 12 }, (_, i) => `Shared Number ${String.fromCharCode(65 + i)}`);
    sync(
      program().id,
      names.map((full_name) => ({ full_name, mobile: "9822099999" })),
    );
    const session = d.sessions.find((s) => s.program_id === program().id && s.title === "Final Quiz")!;
    const joined = new Set<string>();
    for (const name of names) {
      const res = participantHandlers.join!(
        ctx({ body: { join_code: session.join_code, mobile: "9822099999", name } }),
      ) as { token: string; is_walkin: boolean };
      const auth = resolveParticipant(d, new Request("http://x", { headers: { "x-participant-token": res.token } }));
      expect(d.participants.find((p) => p.id === auth.pp.participant_id)!.full_name).toBe(name);
      expect(res.is_walkin).toBe(false);
      joined.add(auth.pp.participant_id);
    }
    expect(joined.size).toBe(12);
  });
});

describe("join rate limits count failures only", () => {
  const code = (fn: () => unknown) => {
    try {
      fn();
    } catch (e) {
      if (e instanceof MockError) return e.code;
      throw e;
    }
    return "no error";
  };
  const join = (ip: string, join_code: string, mobile: string, name: string) =>
    participantHandlers.join!(ctx({ ip, body: { join_code, mobile, name } }));

  it("guessing numbers is stopped: the sixth wrong try for one number is refused", () => {
    clearRateLimits();
    const feedback = d.sessions.find((s) => s.program_id === program().id && s.title === "Day 1 Feedback")!; // walk-ins off
    const codes = Array.from({ length: 6 }, (_, i) =>
      code(() => join(`10.8.${i}.1`, feedback.join_code, "9000000001", "Guesser")),
    );
    expect(codes.slice(0, 5)).toEqual(Array(5).fill("MOBILE_NOT_REGISTERED"));
    expect(codes[5]).toBe("RATE_LIMITED");
  });

  it("a hall of people on one Wi-Fi address can all join", () => {
    clearRateLimits();
    const session = d.sessions.find((s) => s.program_id === program().id && s.title === "Final Quiz")!; // walk-ins on
    const results = Array.from({ length: 40 }, (_, i) =>
      code(() => join("203.0.113.7", session.join_code, `98220${String(30000 + i)}`, `Hall Person ${i}`)),
    );
    expect(results.every((r) => r === "no error")).toBe(true);
  });
});
