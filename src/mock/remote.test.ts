/**
 * The built-in backend on Vercel, with its data in a hosted database (src/mock/remoteStore.ts). The database is replaced by
 * a fake one kept in memory, so nothing real is contacted. Several "server copies" are made by forgetting what the
 * module remembers between requests (as a second Vercel copy would).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MockDb } from "./db";
import { remoteStore, setRemoteStoreForTests, type RemoteStore, type Snapshot } from "./remoteStore";
import { handleV1 } from "./router";
import { signSession, signedSessionsOn } from "./signedSession";

/** A database in memory. `beforeSave` lets a test play another person who saves at the same moment. */
class FakeStore implements RemoteStore {
  snap: Snapshot | null = null;
  saves = 0;
  loads = 0;
  versions = 0;
  beforeSave: (() => void) | null = null;
  down = false;
  private check() {
    if (this.down) throw new Error("the database is not reachable");
  }
  async version() {
    this.check();
    this.versions += 1;
    return this.snap?.version ?? null;
  }
  async load() {
    this.check();
    this.loads += 1;
    return this.snap ? { ...this.snap } : null;
  }
  async create(text: string) {
    this.check();
    if (this.snap) return null;
    this.snap = { version: 1, text };
    return 1;
  }
  async save(text: string, expected: number) {
    this.check();
    this.saves += 1;
    const hook = this.beforeSave;
    this.beforeSave = null;
    hook?.();
    if (!this.snap || this.snap.version !== expected) return null;
    this.snap = { version: expected + 1, text };
    return expected + 1;
  }
  data(): MockDb {
    return JSON.parse(this.snap!.text) as MockDb;
  }
}

const ADMIN = { email: "first@example.org", password: "a-long-first-password" };
let store: FakeStore;

/** A new server copy: it remembers nothing, but the database is the same. */
const newCopy = () => setRemoteStoreForTests(store);

async function call(method: string, path: string, opts: { token?: string; body?: unknown } = {}) {
  const res = await handleV1(
    new Request(`http://x.test/api/v1${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    }),
    path.split("?")[0]!,
  );
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a test helper that reads many different replies
  return { status: res.status, json: (await res.json()) as Record<string, any> };
}

const signIn = async (email = ADMIN.email, password = ADMIN.password) =>
  (await call("POST", "/auth/login", { body: { email, password } })).json.token as string;

beforeEach(() => {
  store = new FakeStore();
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("MCCIA_MODE", "production");
  vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "false");
  vi.stubEnv("MCCIA_ADMIN_EMAIL", ADMIN.email);
  vi.stubEnv("MCCIA_ADMIN_PASSWORD", ADMIN.password);
  vi.stubEnv("MCCIA_ADMIN_NAME", "First Admin");
  newCopy();
});
afterEach(() => {
  setRemoteStoreForTests(undefined);
  vi.unstubAllEnvs();
});

describe("the first start", () => {
  it("makes the database with the first admin from the settings, and that admin can sign in", async () => {
    expect(store.snap).toBeNull();
    const ok = await call("POST", "/auth/login", { body: { email: ADMIN.email, password: ADMIN.password } });
    expect(ok.status).toBe(200);
    expect(ok.json.user).toMatchObject({ email: ADMIN.email, role: "super_admin", name: "First Admin" });
    expect(store.snap?.version).toBeGreaterThanOrEqual(1);
    const data = store.data();
    expect(data.admin_users).toHaveLength(1);
    // an empty start: the three starting templates, no demo people and no demo programs
    expect(data.programs).toHaveLength(0);
    expect(data.participants).toHaveLength(0);
  });

  it("keeps the password scrambled, never as written", async () => {
    await signIn();
    expect(store.snap!.text).not.toContain(ADMIN.password);
  });

  it("refuses a wrong password and an unknown email, with the same plain message", async () => {
    const wrong = await call("POST", "/auth/login", { body: { email: ADMIN.email, password: "not-the-password" } });
    const unknown = await call("POST", "/auth/login", {
      body: { email: "nobody@example.org", password: "whatever-1" },
    });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.json.error.code).toBe("INVALID_CREDENTIALS");
    expect(unknown.json.error.code).toBe("INVALID_CREDENTIALS");
  });

  it("says in the log, not to the visitor, when the first admin was not set", async () => {
    vi.stubEnv("MCCIA_ADMIN_EMAIL", "");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await call("POST", "/auth/login", { body: { email: "a@b.co", password: "12345678" } });
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.json)).not.toContain("MCCIA_ADMIN_EMAIL");
    expect(log.mock.calls.flat().join(" ")).toContain("MCCIA_ADMIN_EMAIL");
    expect(store.snap).toBeNull();
    log.mockRestore();
  });
});

describe("several server copies and one database", () => {
  it("a person added by one copy can sign in on another, and the list is the same everywhere", async () => {
    const token = await signIn();
    const added = await call("POST", "/admin-users", {
      token,
      body: { name: "Second Person", email: "second@example.org", role: "admin", password: "second-password-1" },
    });
    expect(added.status).toBe(201);

    newCopy(); // a different server copy, with nothing remembered
    const there = await signIn("second@example.org", "second-password-1");
    expect(there).toBeTruthy();
    newCopy();
    const list = await call("GET", "/admin-users", { token: await signIn() });
    expect(list.json.items.map((u: { email: string }) => u.email).sort()).toEqual([
      "first@example.org",
      "second@example.org",
    ]);
  });

  it("a sign-in token made on one copy works on another", async () => {
    const token = await signIn();
    newCopy();
    expect((await call("GET", "/auth/me", { token })).status).toBe(200);
  });

  it("two people saving at the same moment both keep their change", async () => {
    const token = await signIn();
    // while the first save is on its way, somebody else saves a change (a second admin) and gets in first
    store.beforeSave = () => {
      const other = store.data();
      other.admin_users.push({ ...other.admin_users[0]!, id: "other-person", email: "other@example.org" });
      store.snap = { version: store.snap!.version + 1, text: JSON.stringify(other) };
    };
    const made = await call("POST", "/programs", {
      token,
      body: { title: "Written at the same time", start_date: "2027-01-10", end_date: "2027-01-10" },
    });
    expect(made.status).toBe(201);
    const data = store.data();
    expect(data.programs.filter((p) => p.title === "Written at the same time")).toHaveLength(1); // made once, not twice
    expect(data.admin_users.map((u) => u.email)).toContain("other@example.org"); // the other person's change is still there
  });

  it("gives up with a plain message when the data keeps changing under one request", async () => {
    const token = await signIn();
    const real = store.save.bind(store);
    store.save = async () => null; // always somebody else first
    const res = await call("POST", "/programs", {
      token,
      body: { title: "Never saved", start_date: "2027-01-10", end_date: "2027-01-10" },
    });
    expect(res.status).toBe(409);
    expect(store.data().programs).toHaveLength(0);
    store.save = real;
  });
});

describe("what is saved and what is not", () => {
  it("a read does not save, and asks for the data only when it changed", async () => {
    const token = await signIn();
    const saves = store.saves;
    const loads = store.loads;
    for (let i = 0; i < 3; i++) expect((await call("GET", "/auth/me", { token })).status).toBe(200);
    expect(store.saves).toBe(saves);
    expect(store.loads).toBe(loads); // the same copy still had the newest version: one tiny question each time
  });

  it("a request that changes nothing does not save", async () => {
    const token = await signIn();
    const saves = store.saves;
    const res = await call("POST", "/auth/login", { body: { email: ADMIN.email, password: ADMIN.password } });
    expect(res.status).toBe(200);
    // signing in makes a session, so that one does save; an ordinary read of the list does not
    const before = store.saves;
    await call("GET", "/programs", { token });
    expect(store.saves).toBe(before);
    expect(before).toBeGreaterThan(saves - 1);
  });

  it("failed sign-ins are remembered across server copies, so guessing is slowed down on every copy", async () => {
    let last = 0;
    for (let i = 0; i < 9; i++) {
      newCopy();
      last = (await call("POST", "/auth/login", { body: { email: ADMIN.email, password: `guess-number-${i}` } }))
        .status;
    }
    expect(last).toBe(429);
    newCopy();
    expect((await call("POST", "/auth/login", { body: { email: ADMIN.email, password: ADMIN.password } })).status).toBe(
      429,
    );
  });

  it("uploading an image says plainly that it is not available yet", async () => {
    const token = await signIn();
    const form = new FormData();
    form.set("file", new File([new Uint8Array([1, 2, 3])], "a.png", { type: "image/png" }));
    const res = await handleV1(
      new Request("http://x.test/api/v1/media", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      }),
      "/media",
    );
    expect(res.status).toBe(501);
    expect(JSON.stringify(await res.json())).toContain("not available on the web version");
  });
});

describe("the emailed feedback link", () => {
  it("shows the standard form when no form was published for the event", async () => {
    const res = await call("GET", "/event-feedback/3172/form");
    expect(res.status).toBe(200);
    expect(res.json.event_id).toBe(3172);
    expect(res.json.screens.length).toBeGreaterThan(0);
  });

  it("shows the form published for the event from the admin screens, to people who are not signed in", async () => {
    const token = await signIn();
    const program = (
      await call("POST", "/programs", {
        token,
        body: {
          external_program_id: "4455",
          title: "Published here",
          start_date: "2027-01-10",
          end_date: "2027-01-10",
        },
      })
    ).json;
    const templates = (await call("GET", "/decks?template=true", { token })).json;
    const deck = templates.items.find((x: { template_category: string }) => x.template_category === "feedback");
    const setup = await call("PUT", `/programs/${program.id}/event-feedback`, {
      token,
      body: { template_deck_id: deck.id },
    });
    expect(setup.status).toBe(200);

    newCopy();
    const form = await call("GET", "/event-feedback/4455/form");
    expect(form.status).toBe(200);
    expect(form.json.event_title).toBe("Published here"); // the published one, not the standard form for everyone
  });

  it("still shows the standard form when the database cannot be reached", async () => {
    store.down = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const form = await call("GET", "/event-feedback/3172/form");
    expect(form.status).toBe(200);
    // everything else says so plainly instead of hanging
    const login = await call("POST", "/auth/login", { body: { email: ADMIN.email, password: ADMIN.password } });
    expect(login.status).toBe(500);
    expect(JSON.stringify(login.json)).toContain("could not reach its database");
    log.mockRestore();
  });
});

describe("testing only: the memory of the server copy (MCCIA_STORAGE=memory)", () => {
  const forget = () => {
    (globalThis as unknown as { __mcciaTestingDb?: unknown }).__mcciaTestingDb = null;
    setRemoteStoreForTests(undefined);
  };
  beforeEach(() => {
    vi.stubEnv("MCCIA_STORAGE", "memory");
    vi.stubEnv("DATABASE_URL", "");
    forget();
  });
  afterEach(() => forget());

  it("works without any database: the first admin signs in, and what one request saves the next one sees", async () => {
    const token = await signIn();
    expect(token).toBeTruthy();
    const added = await call("POST", "/admin-users", {
      token,
      body: { name: "Tester", email: "tester@example.org", role: "presenter", password: "tester-password-1" },
    });
    expect(added.status).toBe(201);
    expect((await call("GET", "/admin-users", { token })).json.items).toHaveLength(2);
    expect(await signIn("tester@example.org", "tester-password-1")).toBeTruthy();
  });

  it("starts empty, with no demo accounts: only the admin from the settings", async () => {
    const token = await signIn();
    const users = (await call("GET", "/admin-users", { token })).json.items as { email: string }[];
    expect(users.map((u) => u.email)).toEqual([ADMIN.email]);
    const demo = await call("POST", "/auth/login", { body: { email: "admin@mccia.test", password: "pulse-admin-1" } });
    expect(demo.status).toBe(401);
  });

  it("a server copy that starts again has empty data and does not know the old sign-in, then the admin signs in again", async () => {
    const token = await signIn();
    expect((await call("GET", "/auth/me", { token })).status).toBe(200);
    forget(); // the copy slept or restarted
    expect((await call("GET", "/auth/me", { token })).status).toBe(401);
    expect(await signIn()).toBeTruthy();
  });

  describe("with MCCIA_SESSION_SECRET: a sign-in is accepted by every server copy", () => {
    const SECRET = "a-test-secret-that-is-at-least-32-characters-long";
    beforeEach(() => {
      vi.stubEnv("MCCIA_SESSION_SECRET", SECRET);
    });

    it("a sign-in made on one copy works on another copy that has its own empty memory", async () => {
      const token = await signIn();
      forget(); // a second copy: its own memory, nothing about the first
      const me = await call("GET", "/auth/me", { token });
      expect(me.status).toBe(200);
      expect(me.json.email).toBe(ADMIN.email);
      expect((await call("GET", "/admin-users", { token })).status).toBe(200);
    });

    it("many requests at once, answered by copies that all start empty, are all accepted", async () => {
      const token = await signIn();
      const answers = [];
      for (let i = 0; i < 12; i++) {
        forget();
        answers.push((await call("GET", "/auth/me", { token })).status);
      }
      expect(answers).toEqual(Array(12).fill(200));
    });

    it("refuses a changed token, a token signed with another secret, an ended one and a made-up one", async () => {
      const token = await signIn();
      const changed = token.slice(0, -2) + (token.endsWith("AA") ? "BB" : "AA");
      expect((await call("GET", "/auth/me", { token: changed })).status).toBe(401);
      const fakeBody = token.split(".")[1]!;
      expect((await call("GET", "/auth/me", { token: `s1.${fakeBody}.not-the-signature` })).status).toBe(401);
      expect((await call("GET", "/auth/me", { token: "s1.e30.e30" })).status).toBe(401);
      expect((await call("GET", "/auth/me", { token: "random-token" })).status).toBe(401);
      const ended = signSession(ADMIN.email, Date.now() - 1000);
      expect((await call("GET", "/auth/me", { token: ended })).status).toBe(401);
      vi.stubEnv("MCCIA_SESSION_SECRET", "another-secret-that-is-also-32-characters-long");
      expect((await call("GET", "/auth/me", { token })).status).toBe(401);
    });

    it("a token for a person who is not on this copy is refused (testing-only limit)", async () => {
      const first = await signIn();
      await call("POST", "/admin-users", {
        token: first,
        body: { name: "Tester", email: "tester@example.org", role: "presenter", password: "tester-password-1" },
      });
      const testers = await signIn("tester@example.org", "tester-password-1");
      expect((await call("GET", "/auth/me", { token: testers })).status).toBe(200);
      forget();
      expect((await call("GET", "/auth/me", { token: testers })).status).toBe(401);
    });

    it("a secret that is too short is not used: sign-ins stay on the copy that made them", async () => {
      vi.stubEnv("MCCIA_SESSION_SECRET", "too-short");
      const token = await signIn();
      expect((await call("GET", "/auth/me", { token })).status).toBe(200);
      forget();
      expect((await call("GET", "/auth/me", { token })).status).toBe(401);
    });

    it("a connected database wins: the normal stored sign-ins are used", async () => {
      expect(signedSessionsOn()).toBe(true);
      vi.stubEnv("DATABASE_URL", "postgresql://user:pw@host.example.org/db");
      setRemoteStoreForTests(undefined);
      expect(signedSessionsOn()).toBe(false);
    });
  });

  it("a connected database wins over the testing memory", () => {
    vi.stubEnv("DATABASE_URL", "postgresql://user:pw@host.example.org/db");
    setRemoteStoreForTests(undefined);
    const store = remoteStore();
    expect(store).not.toBeNull();
    // it is the Neon one: it does not hold anything in the memory of this process
    expect((globalThis as unknown as { __mcciaTestingDb?: unknown }).__mcciaTestingDb ?? null).toBeNull();
  });
});

describe("without a database", () => {
  it("says what to do, and still serves the emailed form", async () => {
    setRemoteStoreForTests(null);
    const login = await call("POST", "/auth/login", { body: { email: "a@b.co", password: "12345678" } });
    expect(login.status).toBe(404);
    expect(JSON.stringify(login.json)).toContain("No database is connected");
    expect((await call("GET", "/event-feedback/3172/form")).status).toBe(200);
  });

  it("uses a Postgres address from the settings, only on Vercel", () => {
    setRemoteStoreForTests(undefined);
    vi.stubEnv("DATABASE_URL", "postgresql://user:pw@host.example.org/db");
    expect(remoteStore()).not.toBeNull();
    setRemoteStoreForTests(undefined);
    vi.stubEnv("VERCEL", "");
    expect(remoteStore()).toBeNull();
    setRemoteStoreForTests(undefined);
    vi.stubEnv("VERCEL", "1");
    vi.stubEnv("DATABASE_URL", "mysql://nope");
    expect(remoteStore()).toBeNull();
  });
});
