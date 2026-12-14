/**
 * The Neon database part of src/mock/remoteStore.ts, with the REAL Neon driver talking to a pretend Neon server (the
 * driver's `fetchFunction` is replaced), so that the SQL, the driver's reply format and the whole sign-in path are
 * checked without a real database.
 */
import { neonConfig } from "@neondatabase/serverless";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { remoteStore, setRemoteStoreForTests } from "./remoteStore";
import { handleV1 } from "./router";

/** What the pretend server keeps and what it was asked. */
const pretend = {
  row: null as { version: number; doc: string } | null,
  statements: [] as string[],
  headers: [] as Record<string, string>[],
  failNext: false,
};

const INT8 = 20;
const TEXT = 25;

/** Answers the few statements of remoteStore.ts the way Neon's HTTP endpoint does (raw text, rows as arrays). */
const pretendNeon = async (_url: unknown, init?: RequestInit): Promise<Response> => {
  if (pretend.failNext) {
    pretend.failNext = false;
    return new Response("service unavailable", { status: 503 });
  }
  const { query, params } = JSON.parse(String(init?.body)) as { query: string; params: unknown[] };
  pretend.statements.push(query.replace(/\s+/g, " ").trim());
  pretend.headers.push(init?.headers as Record<string, string>);
  const reply = (command: string, fields: [string, number][], rows: (string | null)[][]) =>
    Response.json({
      command,
      rowCount: rows.length,
      rows,
      fields: fields.map(([name, dataTypeID]) => ({ name, dataTypeID })),
    });
  if (query.startsWith("CREATE TABLE IF NOT EXISTS mccia_state")) return reply("CREATE", [], []);
  if (query.startsWith("SELECT version FROM mccia_state"))
    return reply("SELECT", [["version", INT8]], pretend.row ? [[String(pretend.row.version)]] : []);
  if (query.startsWith("SELECT version, doc FROM mccia_state"))
    return reply(
      "SELECT",
      [
        ["version", INT8],
        ["doc", TEXT],
      ],
      pretend.row ? [[String(pretend.row.version), pretend.row.doc]] : [],
    );
  if (query.startsWith("INSERT INTO mccia_state")) {
    if (pretend.row) return reply("INSERT", [["version", INT8]], []);
    pretend.row = { version: 1, doc: String(params[0]) };
    return reply("INSERT", [["version", INT8]], [["1"]]);
  }
  if (query.startsWith("UPDATE mccia_state SET version")) {
    if (!pretend.row || pretend.row.version !== Number(params[1])) return reply("UPDATE", [["version", INT8]], []);
    pretend.row = { version: pretend.row.version + 1, doc: String(params[0]) };
    return reply("UPDATE", [["version", INT8]], [[String(pretend.row.version)]]);
  }
  return Response.json({ message: `unexpected statement: ${query}` }, { status: 400 });
};

beforeEach(() => {
  pretend.row = null;
  pretend.statements = [];
  pretend.headers = [];
  pretend.failNext = false;
  neonConfig.fetchFunction = pretendNeon;
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("DATABASE_URL", "postgresql://user:secret-pw@ep-test-123.ap-south-1.aws.neon.tech/neondb?sslmode=require");
  setRemoteStoreForTests(undefined); // look at the settings again
});
afterEach(() => {
  neonConfig.fetchFunction = undefined;
  setRemoteStoreForTests(undefined);
  vi.unstubAllEnvs();
});

describe("the Neon database", () => {
  it("makes its table once, then saves, reads and refuses an out-of-date save", async () => {
    const store = remoteStore()!;
    expect(store).not.toBeNull();
    expect(await store.version()).toBeNull(); // nothing saved yet
    expect(await store.load()).toBeNull();

    const text = JSON.stringify({ n: 'ā – ₹ "quoted" \\ back\nline', big: "x".repeat(300_000) });
    expect(await store.create(text)).toBe(1);
    expect(await store.create("someone else, later")).toBeNull(); // somebody was first
    expect(await store.version()).toBe(1);
    expect(await store.load()).toEqual({ version: 1, text }); // exactly what was saved, bigger than 300 KB too

    expect(await store.save('{"n":2}', 1)).toBe(2);
    expect(await store.save('{"n":3}', 1)).toBeNull(); // saved against version 1, but it is 2 now
    expect(await store.load()).toEqual({ version: 2, text: '{"n":2}' });
    expect(typeof (await store.version())).toBe("number"); // a number, not the text "2"
  });

  it("makes the table only once per server copy, and sends the address in the header, never in the text", async () => {
    const store = remoteStore()!;
    await store.version();
    await store.version();
    await store.load();
    expect(pretend.statements.filter((s) => s.startsWith("CREATE TABLE"))).toHaveLength(1);
    expect(pretend.statements.join(" ")).not.toContain("secret-pw");
    expect(pretend.headers[0]!["Neon-Connection-String"]).toContain("ep-test-123");
  });

  it("tries to make the table again after a failure, instead of staying broken", async () => {
    const store = remoteStore()!;
    pretend.failNext = true;
    await expect(store.version()).rejects.toThrow();
    expect(await store.version()).toBeNull();
  });

  it("works through the whole API: first start, sign-in, a change, and a second server copy", async () => {
    vi.stubEnv("MCCIA_MODE", "production");
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "false");
    vi.stubEnv("MCCIA_ADMIN_EMAIL", "first@example.org");
    vi.stubEnv("MCCIA_ADMIN_PASSWORD", "a-long-first-password");
    const call = async (method: string, path: string, body?: unknown, token?: string) => {
      const res = await handleV1(
        new Request(`http://x.test/api/v1${path}`, {
          method,
          headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: body === undefined ? undefined : JSON.stringify(body),
        }),
        path,
      );
      return { status: res.status, json: (await res.json()) as { token?: string; items?: { email: string }[] } };
    };
    const login = await call("POST", "/auth/login", { email: "first@example.org", password: "a-long-first-password" });
    expect(login.status).toBe(200);
    expect(pretend.row!.doc).not.toContain("a-long-first-password");

    const added = await call(
      "POST",
      "/admin-users",
      { name: "Second", email: "second@example.org", role: "presenter", password: "second-password-1" },
      login.json.token,
    );
    expect(added.status).toBe(201);

    setRemoteStoreForTests(undefined); // a second server copy: nothing remembered, same database
    const second = await call("POST", "/auth/login", { email: "second@example.org", password: "second-password-1" });
    expect(second.status).toBe(200);
  });
});
