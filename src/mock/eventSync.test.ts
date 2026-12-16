/**
 * Programs from the MCCIA website: what a sync creates and changes, what it never touches, and how it fails.
 * The events system is replaced by a fake `fetch`, so nothing real is contacted.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { EventSyncResult } from "@/lib/schemas";
import type { MockDb } from "./db";
import {
  autoSyncIfDue,
  pastDays,
  resetSyncState,
  runEventSync,
  sampleEvents,
  statusFromDates,
  syncStatus,
} from "./eventSync";
import { eventSyncHandlers } from "./handlers/eventSync";
import { MockError, type Ctx } from "./http";
import { buildSeed } from "./seed";

let d: MockDb;
const who = { id: "admin-1", name: "Test Admin" };
const URL_OK = "https://events.example.org/api/events/";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fakeFetch = (reply: () => Response | Promise<Response>) =>
  vi.fn(async () => reply()) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
const code = async (fn: () => Promise<unknown>) => {
  try {
    await fn();
  } catch (e) {
    if (e instanceof MockError) return e.code;
    throw e;
  }
  return "no error";
};
const today = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
const addDays = (n: number) => new Date(Date.parse(`${today()}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const ev = (id: number, over: object = {}) => ({
  event_id: id,
  title: `Event ${id}`,
  start_date: addDays(5),
  end_date: addDays(6),
  venue: "Pune",
  ...over,
});

beforeEach(() => {
  d = buildSeed();
  resetSyncState();
  vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "false");
  vi.stubEnv("MCCIA_MODE", "production");
  vi.stubEnv("EVENTS_API_URL", "");
  vi.stubEnv("EVENTS_API_KEY", "");
  vi.stubEnv("EVENTS_SYNC_MINUTES", "");
  vi.stubEnv("EVENTS_PAST_DAYS", "");
});
afterEach(() => vi.unstubAllEnvs());

describe("without an events address", () => {
  it("a real installation says the address is missing, and nothing changes", async () => {
    const before = d.programs.length;
    expect(await code(() => runEventSync(d, who))).toBe("EVENTS_NOT_CONFIGURED");
    expect(d.programs).toHaveLength(before);
    expect(syncStatus(d)).toMatchObject({ configured: false, source: null, auto_minutes: null });
  });

  it("local testing uses a few made-up events, as programs without a company, and does not repeat itself", async () => {
    vi.stubEnv("MCCIA_MODE", "");
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "true");
    const before = d.programs.length;
    const first = await runEventSync(d, who);
    expect(first).toMatchObject({
      ok: true,
      source: "sample",
      created: 4,
      updated: 0,
      trigger: "button",
      by: "Test Admin",
    });
    expect(d.programs).toHaveLength(before + 4);
    const made = d.programs.find((p) => p.external_program_id === "3172")!;
    expect(made).toMatchObject({ company_id: null, show_client_logo: false, status: "ongoing" });
    expect(d.programs.find((p) => p.external_program_id === "3101")!.status).toBe("completed");
    expect(d.programs.find((p) => p.external_program_id === "3180")!.status).toBe("scheduled");
    const second = await runEventSync(d, who);
    expect(second).toMatchObject({ created: 0, updated: 0, unchanged: 4 });
    expect(syncStatus(d)).toMatchObject({ configured: true, source: "sample", auto_minutes: null });
  });
});

describe("with the events system's address", () => {
  beforeEach(() => vi.stubEnv("EVENTS_API_URL", URL_OK));

  it("creates programs from events, with no company, no trainers and the event id as external id", async () => {
    const before = d.programs.length;
    const f = fakeFetch(() => json({ results: [ev(5001), ev(5002, { venue: undefined, mode: "Online" })] }));
    const r = await runEventSync(d, who, f);
    expect(r).toMatchObject({
      ok: true,
      source: "events_api",
      fetched: 2,
      created: 2,
      updated: 0,
      unchanged: 0,
      skipped: 0,
      error: null,
    });
    expect(d.programs).toHaveLength(before + 2);
    const p = d.programs.find((x) => x.external_program_id === "5002")!;
    expect(p).toMatchObject({
      title: "Event 5002",
      company_id: null,
      venue: null,
      delivery_mode: "online",
      status: "scheduled",
    });
    expect(d.program_trainers.some((t) => t.program_id === p.id)).toBe(false);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("updates the facts of a program that already has the event id and leaves everything else alone", async () => {
    const mine = d.programs[0]!;
    const eventId = Number(mine.external_program_id);
    const trainers = d.program_trainers.filter((t) => t.program_id === mine.id).length;
    const participants = d.program_participants.filter((x) => x.program_id === mine.id).length;
    const sessions = d.sessions.filter((s) => s.program_id === mine.id).length;
    const company = mine.company_id;
    const handMade = d.programs.find((p) => p.id !== mine.id)!; // not in the events list: must stay
    const handMadeBefore = JSON.stringify(handMade);
    const r = await runEventSync(
      d,
      who,
      fakeFetch(() => json([ev(eventId, { title: "A new title", venue: "New hall" })])),
    );
    expect(r).toMatchObject({ created: 0, updated: 1 });
    expect(mine).toMatchObject({
      title: "A new title",
      venue: "New hall",
      start_date: addDays(5),
      status: "scheduled",
    });
    expect(mine.company_id).toBe(company); // an older program keeps its company
    expect(d.program_trainers.filter((t) => t.program_id === mine.id)).toHaveLength(trainers);
    expect(d.program_participants.filter((x) => x.program_id === mine.id)).toHaveLength(participants);
    expect(d.sessions.filter((s) => s.program_id === mine.id)).toHaveLength(sessions);
    expect(JSON.stringify(handMade)).toBe(handMadeBefore);
  });

  it("takes the status from the dates, keeps a draft a draft, and follows 'cancelled'", async () => {
    await runEventSync(
      d,
      who,
      fakeFetch(() => json([ev(6001, { start_date: addDays(-10), end_date: addDays(-9) }), ev(6002), ev(6003)])),
    );
    const status = (id: string) => d.programs.find((p) => p.external_program_id === id)!.status;
    expect([status("6001"), status("6002"), status("6003")]).toEqual(["completed", "scheduled", "scheduled"]);
    d.programs.find((p) => p.external_program_id === "6002")!.status = "draft";
    await runEventSync(
      d,
      who,
      fakeFetch(() => json([ev(6001), ev(6002), ev(6003, { status: "Cancelled" })])),
    );
    expect([status("6001"), status("6002"), status("6003")]).toEqual(["scheduled", "draft", "cancelled"]);
    await runEventSync(
      d,
      who,
      fakeFetch(() => json([ev(6003)])),
    );
    expect(status("6003")).toBe("scheduled"); // the events system is the source of truth
  });

  it("follows the next page on the same secure address and nowhere else", async () => {
    const pages: Record<string, unknown> = {
      [URL_OK]: { results: [ev(7001)], next: `${URL_OK}?page=2` },
      [`${URL_OK}?page=2`]: { results: [ev(7002)], next: "https://evil.example.com/steal?page=3" },
    };
    const f = fakeFetch(() => json({}));
    f.mockImplementation(async (u: string) => json(pages[u] ?? { results: [ev(7999)] }));
    const r = await runEventSync(d, who, f);
    expect(r.created).toBe(2);
    expect(f.mock.calls.map((c: unknown[]) => c[0])).toEqual([URL_OK, `${URL_OK}?page=2`]);
  });

  it("sends the secret key only when one is set, and never to a plain http address", async () => {
    const f = fakeFetch(() => json([ev(8001)]));
    await runEventSync(d, who, f);
    expect((f.mock.calls[0]![1] as RequestInit).headers).not.toHaveProperty("X-App-Key");
    vi.stubEnv("EVENTS_API_KEY", "shared-secret");
    await runEventSync(d, who, f);
    expect((f.mock.calls[1]![1] as RequestInit).headers).toMatchObject({ "X-App-Key": "shared-secret" });
    vi.stubEnv("EVENTS_API_URL", "http://events.example.org/api/events/");
    const refused = fakeFetch(() => json([]));
    expect(await code(() => runEventSync(d, who, refused))).toBe("EVENTS_API_FAILED");
    expect(refused).not.toHaveBeenCalled();
  });

  it("leaves out events that ended more than 90 days ago, says how many, and never touches programs it left out", async () => {
    const old = ev(141, { start_date: addDays(-400), end_date: addDays(-400) });
    const edge = ev(142, { start_date: addDays(-91), end_date: addDays(-91) });
    const justIn = ev(143, { start_date: addDays(-90), end_date: addDays(-90) });
    const f = fakeFetch(() => json({ success: true, events: [old, edge, justIn, ev(144)] }));
    d.programs.push({ ...d.programs[0]!, id: "kept", external_program_id: "141", title: "Typed by hand 2018" });
    const r = await runEventSync(d, who, f);
    expect(r).toMatchObject({ ok: true, fetched: 4, created: 2, older: 2, skipped: 0 });
    expect(d.programs.map((p) => p.external_program_id).filter((x) => ["142", "143", "144"].includes(x ?? ""))).toEqual(
      ["143", "144"],
    );
    expect(d.programs.find((p) => p.id === "kept")!.title).toBe("Typed by hand 2018");
  });

  it("EVENTS_PAST_DAYS changes how far back to go: 0 = only events not over yet, 99999 = everything", async () => {
    const list = [
      ev(150, { start_date: addDays(-1), end_date: addDays(-1) }),
      ev(151, { start_date: addDays(-3000), end_date: addDays(-3000) }),
      ev(152),
    ];
    vi.stubEnv("EVENTS_PAST_DAYS", "0");
    expect(
      await runEventSync(
        d,
        who,
        fakeFetch(() => json(list)),
      ),
    ).toMatchObject({ created: 1, older: 2 });
    vi.stubEnv("EVENTS_PAST_DAYS", "99999");
    expect(
      await runEventSync(
        d,
        who,
        fakeFetch(() => json(list)),
      ),
    ).toMatchObject({ created: 2, older: 0 });
    vi.stubEnv("EVENTS_PAST_DAYS", "banana");
    expect(pastDays()).toBe(90);
    vi.stubEnv("EVENTS_PAST_DAYS", "");
    expect(pastDays()).toBe(90);
  });

  it("reports skipped events with the reason and still creates the good ones", async () => {
    const r = await runEventSync(
      d,
      who,
      fakeFetch(() => json([ev(9001), { title: "No id", start_date: addDays(2) }])),
    );
    expect(r).toMatchObject({ ok: true, created: 1, skipped: 1, fetched: 2 });
    expect(r.problems[0]).toMatch(/not a number/);
  });

  it("fails in plain words and remembers the failure: a wrong status, a page that is not JSON, no connection, a slow answer", async () => {
    const cases: [() => Response | Promise<Response>, RegExp][] = [
      [() => new Response("nope", { status: 500 }), /HTTP 500/],
      [() => new Response("<h1>Not Found</h1>", { status: 404 }), /not found on the MCCIA website \(HTTP 404\)/],
      [() => json({ success: false, message: "Unable to fetch events." }, 500), /HTTP 500: "Unable to fetch events\."/],
      [() => json({ success: false, message: "Not allowed" }), /refused: "Not allowed"/],
      [() => new Response("<html>Server Error (500)</html>", { status: 200 }), /not JSON/],
      [
        () => {
          throw new TypeError("fetch failed", { cause: { code: "ENOTFOUND" } });
        },
        /ENOTFOUND/,
      ],
      [
        () => {
          throw Object.assign(new Error("timed out"), { name: "TimeoutError" });
        },
        /15 seconds/,
      ],
      [() => json({ message: "nothing here" }), /no list of events/],
    ];
    for (const [reply, message] of cases) {
      const before = d.programs.length;
      expect(await code(() => runEventSync(d, who, fakeFetch(reply)))).toBe("EVENTS_API_FAILED");
      expect(d.programs).toHaveLength(before);
      const last = syncStatus(d).last as EventSyncResult;
      expect(last.ok).toBe(false);
      expect(last.error).toMatch(message);
    }
  });

  it("a second sync while one is running is refused", async () => {
    let release!: () => void;
    const slow = fakeFetch(() => new Promise<Response>((res) => (release = () => res(json([ev(9100)])))));
    const first = runEventSync(d, who, slow);
    expect(
      await code(() =>
        runEventSync(
          d,
          who,
          fakeFetch(() => json([])),
        ),
      ),
    ).toBe("CONFLICT");
    release();
    await first;
    expect(
      await code(() =>
        runEventSync(
          d,
          who,
          fakeFetch(() => json([])),
        ),
      ),
    ).toBe("no error");
  });

  it("keeps a history line for what a person did or what changed, not one every time", async () => {
    const lines = () => d.audit_log.filter((a) => a.action === "events.sync").length;
    await runEventSync(
      d,
      who,
      fakeFetch(() => json([ev(9200)])),
    );
    expect(lines()).toBe(1);
    await runEventSync(
      d,
      null,
      fakeFetch(() => json([ev(9200)])),
    ); // automatic, nothing changed
    expect(lines()).toBe(1);
    await runEventSync(
      d,
      null,
      fakeFetch(() => json([ev(9200, { title: "Changed" })])),
    ); // automatic, something changed
    expect(lines()).toBe(2);
    resetSyncState(); // after a restart the last line of the history is shown
    expect(syncStatus(d).last).toMatchObject({ ok: true, updated: 1, trigger: "automatic" });
  });
});

describe("the endpoints", () => {
  const ctx = (over: Partial<Ctx> = {}): Ctx => ({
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
  it("status and sync answer in the shapes of the contract", async () => {
    vi.stubEnv("MCCIA_MODE", "");
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "true");
    const { endpoints } = await import("@/lib/contract/endpoints");
    const run = await eventSyncHandlers.runEventSync!(ctx());
    expect(endpoints.runEventSync.response.safeParse(run).success).toBe(true);
    const status = await eventSyncHandlers.eventSyncStatus!(ctx());
    expect(endpoints.eventSyncStatus.response.safeParse(status).success).toBe(true);
    expect((status as { last: EventSyncResult }).last.by).toBe(d.admin_users[0]!.name);
  });
});

describe("automatic sync", () => {
  beforeEach(() => vi.stubEnv("EVENTS_API_URL", URL_OK));
  const settle = () => new Promise((r) => setTimeout(r, 20));

  it("runs when due, then waits for the interval, and saves after each run", async () => {
    const f = fakeFetch(() => json([ev(9300)]));
    const save = vi.fn();
    const t0 = Date.now();
    autoSyncIfDue(d, save, f, t0);
    await settle();
    expect(f).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledTimes(1);
    expect(d.programs.some((p) => p.external_program_id === "9300")).toBe(true);
    autoSyncIfDue(d, save, f, t0 + 29 * 60_000);
    await settle();
    expect(f).toHaveBeenCalledTimes(1); // 29 minutes: not yet
    autoSyncIfDue(d, save, f, t0 + 31 * 60_000);
    await settle();
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("tries again sooner after a failure, never throws, and logs the reason", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const f = fakeFetch(() => new Response("down", { status: 503 }));
    const save = vi.fn();
    const t0 = Date.now();
    autoSyncIfDue(d, save, f, t0);
    await settle();
    expect(errors.mock.calls.join(" ")).toMatch(/automatic sync failed.*HTTP 503/);
    autoSyncIfDue(d, save, f, t0 + 4 * 60_000);
    await settle();
    expect(f).toHaveBeenCalledTimes(1);
    autoSyncIfDue(d, save, f, t0 + 6 * 60_000);
    await settle();
    expect(f).toHaveBeenCalledTimes(2);
    errors.mockRestore();
  });

  it("is off with no address, with EVENTS_SYNC_MINUTES=0, and with the made-up events", async () => {
    const f = fakeFetch(() => json([ev(9400)]));
    vi.stubEnv("EVENTS_SYNC_MINUTES", "0");
    autoSyncIfDue(d, vi.fn(), f);
    vi.stubEnv("EVENTS_SYNC_MINUTES", "");
    vi.stubEnv("EVENTS_API_URL", "");
    vi.stubEnv("MCCIA_MODE", "");
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "true");
    autoSyncIfDue(d, vi.fn(), f);
    await settle();
    expect(f).not.toHaveBeenCalled();
  });

  it("EVENTS_SYNC_MINUTES sets the interval", async () => {
    vi.stubEnv("EVENTS_SYNC_MINUTES", "10");
    expect(syncStatus(d).auto_minutes).toBe(10);
    vi.stubEnv("EVENTS_SYNC_MINUTES", "abc");
    expect(syncStatus(d).auto_minutes).toBeNull();
  });
});

describe("small rules", () => {
  it("status from the dates, in India's today", () => {
    expect(statusFromDates("2026-12-12", "2026-12-13", "2026-12-11")).toBe("scheduled");
    expect(statusFromDates("2026-12-12", "2026-12-13", "2026-12-12")).toBe("ongoing");
    expect(statusFromDates("2026-12-12", "2026-12-13", "2026-12-13")).toBe("ongoing");
    expect(statusFromDates("2026-12-12", "2026-12-13", "2026-12-14")).toBe("completed");
  });
  it("the made-up events are made relative to today, with one that has ended", () => {
    const s = sampleEvents("2026-12-11");
    expect(s.map((e) => e.event_id)).toEqual(["3172", "3180", "3188", "3101"]);
    expect(s[0]).toMatchObject({ start_date: "2026-12-10", end_date: "2026-12-12" });
    expect(s[3]!.end_date < "2026-12-11").toBe(true);
  });
});
