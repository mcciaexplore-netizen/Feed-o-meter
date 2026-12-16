/**
 * The app's data on Vercel. Vercel has no disk that lasts and runs several copies of the server at once, so the data
 * lives in a hosted database (Neon, a Postgres service from the Vercel Storage tab) instead of in memory plus a file.
 *
 * How it works, in plain words:
 *  - The whole database of the app (the same JSON that a real installation keeps in SQLite) is ONE row of a table.
 *    Each web request reads it, works on its own copy, and writes it back only if the request changed something.
 *  - The row has a version number. A write says "replace version 7"; if somebody else already made version 8, the write is
 *    refused and the request is simply run again on version 8. So two people saving at the same moment never overwrite
 *    each other (the second one just waits a few milliseconds more).
 *  - Reading is cheap: one tiny query asks for the version number; the data itself is downloaded only when it changed.
 *
 * This is fine for the admin screens and the feedback forms, which is what a small team and a few hundred people use.
 * A big live quiz with hundreds of phones is better run on the office computer (START-APP.bat).
 *
 * Settings (server only): DATABASE_URL (Vercel fills it in when the Neon database is connected to the project), or
 * MCCIA_DATABASE_URL to use another one.
 *
 * FOR TESTING ONLY, with no database yet: MCCIA_STORAGE=memory keeps the same data in the memory of the server copy
 * instead. It starts empty (with the first admin) and everything is gone whenever that copy sleeps or restarts, and a
 * second copy starts with its own empty data. Nobody should enter real data there. A connected database always wins.
 */
import type { MockDb } from "./db";

export interface Snapshot {
  version: number;
  /** The whole database as JSON text */
  text: string;
}

export interface RemoteStore {
  /** The version of what is saved, or null when nothing is saved yet. One tiny query. */
  version(): Promise<number | null>;
  load(): Promise<Snapshot | null>;
  /** The first save. Returns the version, or null when somebody else saved first. */
  create(text: string): Promise<number | null>;
  /** Replace the data, but only if it is still `expected`. Returns the new version, or null when it has moved on. */
  save(text: string, expected: number): Promise<number | null>;
}

const MAX_TRIES = 4;

interface Holder {
  store: RemoteStore | null | undefined; // undefined = not looked at yet
  cache: Snapshot | null;
  memory?: boolean; // the testing-only memory copy is the one in use
}
const g = globalThis as unknown as { __mcciaRemote?: Holder };
const holder: Holder = (g.__mcciaRemote ??= { store: undefined, cache: null });

// ---------- the Neon database ----------

const databaseUrl = () =>
  (process.env.MCCIA_DATABASE_URL || process.env.DATABASE_URL || process.env.POSTGRES_URL || "").trim();

function neonStore(url: string): RemoteStore {
  type Query = (text: string, params?: unknown[]) => Promise<Record<string, unknown>[]>;
  let ready: Promise<Query> | null = null;
  const query = (): Promise<Query> =>
    (ready ??= (async () => {
      const { neon } = await import("@neondatabase/serverless");
      const sql = neon(url);
      const q: Query = (text, params) => sql.query(text, params ?? []) as Promise<Record<string, unknown>[]>;
      await q(
        "CREATE TABLE IF NOT EXISTS mccia_state (" +
          "id integer PRIMARY KEY CHECK (id = 1), version bigint NOT NULL, doc text NOT NULL, " +
          "updated_at timestamptz NOT NULL DEFAULT now())",
      );
      return q;
    })().catch((err: unknown) => {
      ready = null; // try again on the next request
      throw err;
    }));
  const num = (v: unknown) => (v === undefined || v === null ? null : Number(v));
  return {
    async version() {
      const rows = await (await query())("SELECT version FROM mccia_state WHERE id = 1");
      return num(rows[0]?.version);
    },
    async load() {
      const rows = await (await query())("SELECT version, doc FROM mccia_state WHERE id = 1");
      const row = rows[0];
      return row ? { version: Number(row.version), text: String(row.doc) } : null;
    },
    async create(text) {
      const rows = await (
        await query()
      )("INSERT INTO mccia_state (id, version, doc) VALUES (1, 1, $1) ON CONFLICT (id) DO NOTHING RETURNING version", [
        text,
      ]);
      return num(rows[0]?.version);
    },
    async save(text, expected) {
      const rows = await (
        await query()
      )(
        "UPDATE mccia_state SET version = version + 1, doc = $1, updated_at = now() WHERE id = 1 AND version = $2 RETURNING version",
        [text, expected],
      );
      return num(rows[0]?.version);
    },
  };
}

// ---------- testing only: in the memory of this server copy ----------

function memoryStore(): RemoteStore {
  const m = globalThis as unknown as { __mcciaTestingDb?: Snapshot | null };
  return {
    async version() {
      return m.__mcciaTestingDb?.version ?? null;
    },
    async load() {
      return m.__mcciaTestingDb ? { ...m.__mcciaTestingDb } : null;
    },
    async create(text) {
      if (m.__mcciaTestingDb) return null;
      m.__mcciaTestingDb = { version: 1, text };
      return 1;
    },
    async save(text, expected) {
      if (!m.__mcciaTestingDb || m.__mcciaTestingDb.version !== expected) return null;
      m.__mcciaTestingDb = { version: expected + 1, text };
      return expected + 1;
    },
  };
}

/** The hosted database (or the testing-only memory copy), or null when there is neither. */
export function remoteStore(): RemoteStore | null {
  if (holder.store !== undefined) return holder.store;
  const url = databaseUrl();
  const wanted = Boolean(process.env.VERCEL) || process.env.MCCIA_STORAGE === "remote";
  if (wanted && /^postgres(ql)?:\/\//i.test(url)) holder.store = neonStore(url);
  else {
    holder.memory = process.env.MCCIA_STORAGE === "memory";
    holder.store = holder.memory ? memoryStore() : null;
  }
  return holder.store;
}

/** True when the data lives only in the memory of this server copy (the testing-only mode, no database). */
export function testingMemoryInUse(): boolean {
  return remoteStore() !== null && holder.memory === true;
}

/** For tests only: use this store (or none), and forget what was remembered. */
export function setRemoteStoreForTests(store: RemoteStore | null | undefined, memory = false) {
  holder.store = store;
  holder.memory = memory;
  holder.cache = null;
}

// ---------- reading and writing the data ----------

async function current(store: RemoteStore, makeFirst: () => MockDb): Promise<Snapshot> {
  const v = await store.version();
  if (v !== null && holder.cache && holder.cache.version === v) return holder.cache;
  const loaded = await store.load();
  if (loaded) return (holder.cache = loaded);
  // a new, empty database: make it (with the first admin) and save it
  const text = JSON.stringify(makeFirst());
  const made = await store.create(text);
  if (made !== null) return (holder.cache = { version: made, text });
  const again = await store.load(); // somebody else made it a moment ago
  if (!again) throw new Error("The database could not be created.");
  return (holder.cache = again);
}

/**
 * Run `work` on a private copy of the data. A request that changes something saves the new data and is run again on the
 * newest data when somebody else saved first. A read (`mutates` false) never saves: it answers from what it read.
 * Returns null when the data kept changing under a request for four tries in a row.
 */
export async function runOnRemote<T>(
  store: RemoteStore,
  makeFirst: () => MockDb,
  mutates: boolean,
  work: (d: MockDb) => Promise<T>,
): Promise<T | null> {
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const snap = await current(store, makeFirst);
    const d = JSON.parse(snap.text) as MockDb;
    const result = await work(d);
    if (!mutates) return result;
    const after = JSON.stringify(d);
    if (after === snap.text) return result; // nothing changed: nothing to save
    const saved = await store.save(after, snap.version);
    if (saved !== null) {
      holder.cache = { version: saved, text: after };
      return result;
    }
    holder.cache = null; // somebody else got there first: read the newest and run this request again
  }
  return null;
}
