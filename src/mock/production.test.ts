/**
 * The pieces of a real installation: hashed passwords, the first data, and the SQLite database.
 * Every test uses its own temporary folder, so none touches .mock-data or data/.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MOCK_SCHEMA_VERSION, type MockDb } from "./db";
import { adminHandlers } from "./handlers/admin";
import { MockError, clearRateLimits, type Ctx } from "./http";
import { hashPassword, verifyPassword } from "./password";
import { buildProductionSeed, firstAdminFromEnv } from "./productionSeed";
import { buildSeed } from "./seed";
import { COLLECTIONS, MIGRATIONS, openSqlite } from "./sqlite";

let dir: string;
beforeEach(() => {
  clearRateLimits();
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "mccia-test-"));
});
afterEach(() => {
  vi.unstubAllEnvs();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("passwords", () => {
  it("are saved as a salted hash, never as the password", () => {
    const a = hashPassword("correct horse battery");
    const b = hashPassword("correct horse battery");
    expect(a).not.toContain("correct horse");
    expect(a).not.toBe(b); // a new salt each time
    expect(verifyPassword(a, "correct horse battery")).toBe(true);
    expect(verifyPassword(a, "correct horse batterY")).toBe(false);
    expect(verifyPassword(a, "")).toBe(false);
  });

  it("refuse a damaged or missing saved value", () => {
    expect(verifyPassword(null, "x")).toBe(false);
    expect(verifyPassword("scrypt$1$2", "x")).toBe(false);
    expect(verifyPassword("nonsense", "x")).toBe(false);
  });

  it("the test data's plain passwords work locally but never on a real installation", () => {
    expect(verifyPassword("plain:pulse-admin-1", "pulse-admin-1")).toBe(true);
    expect(verifyPassword("plain:pulse-admin-1", "nope")).toBe(false);
    vi.stubEnv("MCCIA_MODE", "production");
    expect(verifyPassword("plain:pulse-admin-1", "pulse-admin-1")).toBe(false);
  });
});

describe("the first data of a real installation", () => {
  const admin = { name: "Asha Rao", email: "asha@mcciapune.com", password: "a-long-first-password" };

  it("has the three templates and one admin, and nothing else", () => {
    const d = buildProductionSeed(admin);
    expect(d.schema_version).toBe(MOCK_SCHEMA_VERSION);
    expect(d.decks.filter((x) => x.is_template)).toHaveLength(3);
    expect(d.decks.every((x) => x.is_template)).toBe(true);
    expect(d.slides.length).toBeGreaterThan(5);
    const slideIds = new Set(d.slides.map((s) => s.id));
    expect(d.slide_options.every((o) => slideIds.has(o.slide_id))).toBe(true);
    expect(d.admin_users).toHaveLength(1);
    expect(d.admin_users[0]).toMatchObject({ email: admin.email, role: "super_admin", is_active: true });
    // everything that is people, programs or answers starts empty
    for (const c of COLLECTIONS) {
      if (["admin_users", "decks", "slides", "slide_options"].includes(c)) continue;
      expect(d[c], c).toHaveLength(0);
    }
  });

  it("the first admin can sign in, with the right password only, and has no test logins beside them", () => {
    vi.stubEnv("MCCIA_MODE", "production");
    const d = buildProductionSeed(admin);
    const login = (email: string, password: string, ip: string) =>
      (adminHandlers.login as (c: Ctx) => { token: string; user: { email: string } })({
        d,
        body: { email, password },
        ip,
      } as unknown as Ctx);
    expect(login(admin.email, admin.password, "10.0.0.1").user.email).toBe(admin.email);
    const code = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        return e instanceof MockError ? e.code : "other";
      }
      return "no error";
    };
    expect(code(() => login(admin.email, "wrong-password", "10.0.0.2"))).toBe("INVALID_CREDENTIALS");
    expect(code(() => login("admin@mccia.test", "pulse-admin-1", "10.0.0.3"))).toBe("INVALID_CREDENTIALS");
  });

  it("stops guessing one account's password after 8 wrong tries", () => {
    const d = buildProductionSeed(admin);
    const tryLogin = (password: string, ip: string) => {
      try {
        (adminHandlers.login as (c: Ctx) => unknown)({
          d,
          body: { email: admin.email, password },
          ip,
        } as unknown as Ctx);
        return "ok";
      } catch (e) {
        return e instanceof MockError ? e.code : "other";
      }
    };
    // different addresses, so only the per-account limit can be what stops it
    const results = Array.from({ length: 9 }, (_, i) => tryLogin("bad-guess", `10.1.0.${i + 1}`));
    expect(results.slice(0, 8).every((r) => r === "INVALID_CREDENTIALS")).toBe(true);
    expect(results[8]).toBe("RATE_LIMITED");
    expect(tryLogin(admin.password, "10.1.0.99")).toBe("RATE_LIMITED"); // even the right one waits
  });

  it("needs a real email and a password of 8 characters or more", () => {
    expect(() => firstAdminFromEnv({})).toThrow(/first admin/);
    expect(() =>
      firstAdminFromEnv({ MCCIA_ADMIN_EMAIL: "not-an-email", MCCIA_ADMIN_PASSWORD: "longenough" }),
    ).toThrow();
    expect(() => firstAdminFromEnv({ MCCIA_ADMIN_EMAIL: "a@b.org", MCCIA_ADMIN_PASSWORD: "short" })).toThrow();
    expect(firstAdminFromEnv({ MCCIA_ADMIN_EMAIL: "a@b.org", MCCIA_ADMIN_PASSWORD: "longenough" })).toMatchObject({
      name: "Administrator",
      email: "a@b.org",
    });
  });
});

describe("the SQLite database", () => {
  const file = () => path.join(dir, "mccia.db");
  const first = () =>
    buildProductionSeed({ name: "Asha", email: "asha@mcciapune.com", password: "a-long-first-password" });

  it("creates itself on first use, and gives the same data back after closing and opening again", () => {
    const a = openSqlite(file(), first);
    const d = a.data;
    d.companies.push({
      id: "c1",
      name: "ABC Pvt Ltd",
      industry: null,
      city: "Pune",
      contact_name: null,
      contact_email: null,
      contact_phone: null,
      logo_url: null,
      created_at: "2026-12-01T00:00:00.000Z",
    } as MockDb["companies"][number]);
    a.save(d);
    a.close();

    const b = openSqlite(file(), () => {
      throw new Error("must not create again");
    });
    expect(b.data).toEqual(d);
    b.close();
  });

  it("saves changes, updates and deletions, across a restart", () => {
    const a = openSqlite(file(), first);
    const d = a.data;
    const templateName = d.decks[0]!.title;
    d.decks[0]!.title = "Renamed template"; // changed
    const removed = d.slide_options.pop()!; // deleted
    d.audit_log.push({
      id: "a1",
      actor_type: "admin",
      actor_id: null,
      action: "test",
      entity_type: "x",
      entity_id: null,
      details: { n: 1 },
      created_at: "2026-12-01T00:00:00.000Z",
    }); // added
    a.save(d);
    a.close();

    const b = openSqlite(file(), first);
    expect(b.data.decks[0]!.title).toBe("Renamed template");
    expect(b.data.decks[0]!.title).not.toBe(templateName);
    expect(b.data.slide_options.some((o) => o.id === removed.id)).toBe(false);
    expect(b.data.audit_log.map((x) => x.id)).toEqual(["a1"]);
    b.close();
  });

  it("writes only the rows that changed", () => {
    const a = openSqlite(file(), first);
    a.close();
    // a second connection watches the file: SQLite's change counter moves only when something was written
    const mod = process.getBuiltinModule("node:sqlite") as unknown as {
      DatabaseSync: new (f: string) => { prepare(s: string): { get(): Record<string, number> }; close(): void };
    };
    const store = openSqlite(file(), first);
    const watcher = new mod.DatabaseSync(file());
    const version = () => watcher.prepare("PRAGMA data_version").get().data_version!;
    const v0 = version();
    store.save(store.data); // nothing changed
    expect(version()).toBe(v0);
    store.data.decks[0]!.title = "Changed";
    store.save(store.data);
    expect(version()).not.toBe(v0);
    watcher.close();
    store.close();
  });

  it("a failed save writes nothing at all", () => {
    const a = openSqlite(file(), first);
    const d = a.data;
    d.decks[0]!.title = "Should not be saved";
    const loop: Record<string, unknown> = {};
    loop.self = loop;
    d.audit_log.push({ id: "bad", details: loop } as unknown as MockDb["audit_log"][number]);
    expect(() => a.save(d)).toThrow();
    a.close();
    const b = openSqlite(file(), first);
    expect(b.data.decks[0]!.title).not.toBe("Should not be saved");
    expect(b.data.audit_log).toHaveLength(0);
    b.close();
  });

  it("keeps the order of every list, also after rows are added in the middle, removed, or re-sorted", () => {
    const a = openSqlite(file(), first);
    const d = a.data;
    const row = (id: string) =>
      ({
        id,
        actor_type: "admin",
        actor_id: null,
        action: id,
        entity_type: "x",
        entity_id: null,
        details: {},
        created_at: "2026-12-01T00:00:00.000Z",
      }) as MockDb["audit_log"][number];
    const ids = () => d.audit_log.map((x) => x.id);
    const reopened = () => {
      const b = openSqlite(file(), first);
      const out = b.data.audit_log.map((x) => x.id);
      b.close();
      return out;
    };
    d.audit_log.push(row("a"), row("b"), row("c"), row("d"));
    a.save(d);
    expect(reopened()).toEqual(["a", "b", "c", "d"]);

    d.audit_log.splice(1, 1); // remove from the middle
    d.audit_log.push(row("e")); // and add at the end
    a.save(d);
    expect(reopened()).toEqual(["a", "c", "d", "e"]);

    d.audit_log.splice(2, 0, row("x")); // add in the middle
    a.save(d);
    expect(reopened()).toEqual(["a", "c", "x", "d", "e"]);

    d.audit_log.reverse(); // re-sorted in place
    a.save(d);
    expect(reopened()).toEqual(ids());
    expect(ids()).toEqual(["e", "d", "x", "c", "a"]);

    d.audit_log.push(row("f"));
    a.save(d);
    expect(reopened()).toEqual(["e", "d", "x", "c", "a", "f"]);
    a.close();
  });

  it("keeps rows of tables that have two-part keys (for example who upvoted what)", () => {
    const a = openSqlite(file(), first);
    const d = a.data;
    d.qna_upvotes.push({ question_id: "q1", participant_id: "p1", created_at: "2026-12-01T00:00:00.000Z" });
    d.qna_upvotes.push({ question_id: "q1", participant_id: "p2", created_at: "2026-12-01T00:00:00.000Z" });
    a.save(d);
    d.qna_upvotes.splice(0, 1);
    a.save(d);
    a.close();
    const b = openSqlite(file(), first);
    expect(b.data.qna_upvotes.map((u) => u.participant_id)).toEqual(["p2"]);
    b.close();
  });

  it("refuses data made by a newer app, and data it cannot upgrade, without touching it", () => {
    const a = openSqlite(file(), first);
    a.data.schema_version = MOCK_SCHEMA_VERSION + 1;
    a.save(a.data);
    a.close();
    expect(() => openSqlite(file(), first)).toThrow(/newer version/);

    const other = path.join(dir, "old.db");
    const old = openSqlite(other, first);
    old.data.schema_version = MOCK_SCHEMA_VERSION - 1;
    old.save(old.data);
    old.close();
    expect(() => openSqlite(other, first)).toThrow(/no upgrade/);
  });

  it("upgrades older data when an upgrade step exists", () => {
    const file2 = path.join(dir, "old2.db");
    const old = openSqlite(file2, first);
    old.data.schema_version = MOCK_SCHEMA_VERSION - 1;
    old.save(old.data);
    old.close();
    MIGRATIONS[MOCK_SCHEMA_VERSION - 1] = (db) => {
      db.seeded_at = "migrated";
    };
    try {
      const b = openSqlite(file2, first);
      expect(b.data.schema_version).toBe(MOCK_SCHEMA_VERSION);
      expect(b.data.seeded_at).toBe("migrated");
      b.close();
      const c = openSqlite(file2, first); // and it stays upgraded
      expect(c.data.schema_version).toBe(MOCK_SCHEMA_VERSION);
      c.close();
    } finally {
      delete MIGRATIONS[MOCK_SCHEMA_VERSION - 1];
    }
  });

  it("makes one backup copy a day, that opens as a complete database, and keeps the last 14", () => {
    const a = openSqlite(file(), first);
    const made = a.backup();
    expect(made).toMatch(/mccia-\d{4}-\d{2}-\d{2}\.db$/);
    expect(a.backup()).toBeNull(); // already made today
    const backups = path.join(dir, "backups");
    for (let i = 1; i <= 20; i++)
      fs.writeFileSync(path.join(backups, `mccia-2026-01-${String(i).padStart(2, "0")}.db`), "x");
    fs.rmSync(made!); // let today's be made again
    a.backup();
    const kept = fs.readdirSync(backups).filter((f) => f.endsWith(".db"));
    expect(kept).toHaveLength(14);
    expect(kept.some((f) => f === path.basename(made!))).toBe(true);
    a.close();
    const restored = openSqlite(made!, () => {
      throw new Error("a backup is a full database");
    });
    expect(restored.data.admin_users).toHaveLength(1);
    restored.close();
  });

  it("holds a whole demo dataset and gives it back exactly (all 26 tables)", () => {
    const demo = buildSeed();
    const a = openSqlite(file(), () => demo);
    a.close();
    const b = openSqlite(file(), () => {
      throw new Error("no");
    });
    expect(b.data).toEqual(demo);
    expect(COLLECTIONS).toHaveLength(26);
    b.close();
  });
});
