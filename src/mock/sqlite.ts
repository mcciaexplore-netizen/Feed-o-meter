/**
 * The real database of a production installation: one SQLite file (Node's built-in SQLite, so nothing to install).
 *
 * How it works, in plain words:
 *  - Every kind of record has its own table (admin_users, programs, responses ...), one row per record.
 *  - The app keeps the working copy in memory (fast for 100 phones polling every 1.5 s) and writes every change to
 *    the file within a fraction of a second, in one transaction: either all of a save happens or none of it.
 *  - Only rows that changed are written. Each row also remembers its place in the list, so lists come back in the
 *    same order after a restart (newest last).
 *  - The file is opened in WAL mode, so a power cut cannot leave it half-written.
 *  - A copy of the whole database is made once a day (the last 14 are kept).
 *
 * This is the same data the MySQL schema in db/schema.sql describes. A MySQL backend can replace this file later
 * through the API contract; nothing in the screens needs to change.
 */
import fs from "node:fs";
import path from "node:path";
import { MOCK_SCHEMA_VERSION, type MockDb } from "./db";

// ---- the little part of node:sqlite that is used (its typings are not in @types/node 20) ----
type Param = string | number | null;
interface Statement {
  run(...params: Param[]): unknown;
  all(...params: Param[]): Record<string, unknown>[];
  get(...params: Param[]): Record<string, unknown> | undefined;
}
interface Handle {
  exec(sql: string): void;
  prepare(sql: string): Statement;
  close(): void;
}

function openHandle(file: string): Handle {
  const mod = process.getBuiltinModule?.("node:sqlite") as { DatabaseSync: new (file: string) => Handle } | undefined;
  if (!mod) throw new Error("The database needs Node.js 22.13 or newer (Node 24 is recommended). Please update Node.");
  return new mod.DatabaseSync(file);
}

// ---- which fields identify a record in each table ----
type Collection = { [K in keyof MockDb]: MockDb[K] extends unknown[] ? K : never }[keyof MockDb];
const KEYS: Record<Collection, string[]> = {
  admin_users: ["id"],
  admin_tokens: ["token"],
  companies: ["id"],
  trainers: ["id"],
  programs: ["id"],
  program_trainers: ["program_id", "trainer_id"],
  participants: ["id"],
  program_participants: ["id"],
  revoked_access_tokens: ["token_hash"],
  join_tokens: ["id"],
  decks: ["id"],
  slides: ["id"],
  slide_options: ["id"],
  media_assets: ["id"],
  sessions: ["id"],
  session_slide_state: ["session_id", "slide_id"],
  session_participations: ["id"],
  responses: ["id"],
  response_items: ["id"],
  qna_questions: ["id"],
  qna_upvotes: ["question_id", "participant_id"],
  trainer_view_tokens: ["id"],
  event_feedback_forms: ["program_id", "event_id"],
  devteam_feedback_participants: ["id"],
  event_feedback_stats: ["event_id"],
  audit_log: ["id"],
};
export const COLLECTIONS = Object.keys(KEYS) as Collection[];

const keyOf = (c: Collection, row: object) =>
  KEYS[c].map((f) => String((row as Record<string, unknown>)[f])).join("\u0001");

/**
 * Upgrades of an existing database when MOCK_SCHEMA_VERSION goes up. Local test data is simply thrown away and
 * re-seeded on a new version, but a real database holds real answers and must never be: add a function here for
 * every version step (key = the version it upgrades FROM) whenever MockDb changes shape.
 */
export const MIGRATIONS: Record<number, (db: MockDb) => void> = {};

export interface SqliteStore {
  readonly file: string;
  /** The data as it was when the file was opened. */
  readonly data: MockDb;
  /** Write whatever changed since the last save. Throws if the write failed (nothing is half-saved). */
  save(db: MockDb): void;
  /** Make today's backup copy if it does not exist yet. Returns the file, or null if nothing was made. */
  backup(): string | null;
  close(): void;
}

const BACKUP_KEEP = 14;
const table = (c: Collection) => `c_${c}`;

/**
 * Open (or create) the database file. `create` builds the very first data when the file is new.
 */
export function openSqlite(file: string, create: () => MockDb): SqliteStore {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const h = openHandle(file);
  h.exec("PRAGMA journal_mode = WAL");
  h.exec("PRAGMA synchronous = NORMAL");
  h.exec("PRAGMA busy_timeout = 5000");
  h.exec("CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL) WITHOUT ROWID");
  for (const c of COLLECTIONS) {
    h.exec(
      `CREATE TABLE IF NOT EXISTS ${table(c)} (k TEXT PRIMARY KEY, o INTEGER NOT NULL, data TEXT NOT NULL) WITHOUT ROWID`,
    );
    h.exec(`CREATE INDEX IF NOT EXISTS i_${c}_o ON ${table(c)} (o)`);
  }

  const meta = (k: string) => (h.prepare("SELECT v FROM meta WHERE k = ?").get(k)?.v as string | undefined) ?? null;
  // for each table: what each row looked like when last written (to find the rows that changed), and its place in the list
  interface State {
    json: Map<string, string>;
    ord: Map<string, number>;
    next: number;
  }
  const state = new Map<Collection, State>(COLLECTIONS.map((c) => [c, { json: new Map(), ord: new Map(), next: 0 }]));

  const upsertMeta = h.prepare("INSERT INTO meta (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v");
  const upsert = new Map(
    COLLECTIONS.map((c) => [
      c,
      h.prepare(
        `INSERT INTO ${table(c)} (k, o, data) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET o = excluded.o, data = excluded.data`,
      ),
    ]),
  );
  const remove = new Map(COLLECTIONS.map((c) => [c, h.prepare(`DELETE FROM ${table(c)} WHERE k = ?`)]));
  let metaSaved = { version: "", seeded: "" };

  function save(db: MockDb) {
    interface Write {
      c: Collection;
      k: string;
      json: string | null; // null = delete
      o: number;
    }
    const writes: Write[] = [];
    const after = new Map<Collection, State>(); // the state to remember once the transaction has committed
    for (const c of COLLECTIONS) {
      const st = state.get(c)!;
      const rows = db[c] as object[];
      const keys = rows.map((r) => keyOf(c, r));
      const jsons = rows.map((r) => JSON.stringify(r));
      // is the list still in the order it was saved in, with new rows only at the end?
      let renumber = false;
      let lastO = -1;
      let sawNew = false;
      for (const k of keys) {
        const o = st.ord.get(k);
        if (o === undefined) sawNew = true;
        else {
          if (sawNew || o < lastO) renumber = true;
          lastO = o;
        }
      }
      const ord = new Map<string, number>();
      let next = st.next;
      keys.forEach((k, i) => {
        const known = st.ord.get(k);
        const o = renumber ? i : (known ?? next++);
        ord.set(k, o);
        if (renumber && known === undefined) next = i + 1;
        if (st.json.get(k) !== jsons[i] || known !== o) writes.push({ c, k, json: jsons[i]!, o });
      });
      if (renumber) next = keys.length;
      for (const k of st.json.keys()) if (!ord.has(k)) writes.push({ c, k, json: null, o: 0 });
      const json = new Map(keys.map((k, i) => [k, jsons[i]!]));
      if (writes.some((w) => w.c === c)) after.set(c, { json, ord, next });
    }
    const version = String(db.schema_version);
    const metaChanged = metaSaved.version !== version || metaSaved.seeded !== db.seeded_at;
    if (writes.length === 0 && !metaChanged) return;

    h.exec("BEGIN IMMEDIATE");
    try {
      if (metaChanged) {
        upsertMeta.run("schema_version", version);
        upsertMeta.run("seeded_at", db.seeded_at);
      }
      for (const w of writes) {
        if (w.json === null) remove.get(w.c)!.run(w.k);
        else upsert.get(w.c)!.run(w.k, w.o, w.json);
      }
      h.exec("COMMIT");
    } catch (err) {
      try {
        h.exec("ROLLBACK");
      } catch {
        /* already rolled back */
      }
      throw err;
    }
    // only now remember what was written
    for (const [c, st] of after) state.set(c, st);
    metaSaved = { version, seeded: db.seeded_at };
  }

  function load(): MockDb | null {
    const version = meta("schema_version");
    if (version === null) return null; // a new, empty file
    const db = { schema_version: Number(version), seeded_at: meta("seeded_at") ?? new Date().toISOString() } as MockDb;
    for (const c of COLLECTIONS) {
      const rows: unknown[] = [];
      const st = state.get(c)!;
      for (const r of h.prepare(`SELECT k, o, data FROM ${table(c)} ORDER BY o`).all()) {
        rows.push(JSON.parse(r.data as string));
        st.json.set(r.k as string, r.data as string);
        st.ord.set(r.k as string, r.o as number);
        st.next = Math.max(st.next, (r.o as number) + 1);
      }
      (db as unknown as Record<string, unknown>)[c] = rows;
    }
    metaSaved = { version, seeded: db.seeded_at };
    return db;
  }

  let data: MockDb;
  try {
    const loaded = load();
    if (loaded === null) {
      data = create();
      save(data); // a new file: the first save writes everything
    } else {
      data = loaded;
      if (data.schema_version > MOCK_SCHEMA_VERSION)
        throw new Error(
          `The database ${file} was made by a newer version of the app (data version ${data.schema_version}, this app knows ${MOCK_SCHEMA_VERSION}). Update the app; the database was not touched.`,
        );
      if (data.schema_version < MOCK_SCHEMA_VERSION) {
        while (data.schema_version < MOCK_SCHEMA_VERSION) {
          const step = MIGRATIONS[data.schema_version];
          if (!step)
            throw new Error(
              `The database ${file} has data version ${data.schema_version} and no upgrade to ${MOCK_SCHEMA_VERSION} exists. It was not touched. Restore a backup from the backups folder or ask the developer.`,
            );
          step(data);
          data.schema_version += 1;
        }
        save(data);
      }
    }
  } catch (err) {
    h.close(); // do not leave the file locked
    throw err;
  }

  const backupDir = path.join(path.dirname(file), "backups");
  function backup(): string | null {
    const day = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10); // the date in India
    const target = path.join(backupDir, `mccia-${day}.db`);
    if (fs.existsSync(target)) return null;
    fs.mkdirSync(backupDir, { recursive: true });
    h.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
    const old = fs
      .readdirSync(backupDir)
      .filter((f) => /^mccia-\d{4}-\d{2}-\d{2}\.db$/.test(f))
      .sort();
    for (const f of old.slice(0, Math.max(0, old.length - BACKUP_KEEP)))
      fs.rmSync(path.join(backupDir, f), { force: true });
    return target;
  }

  return {
    file,
    data,
    save,
    backup,
    close: () => h.close(),
  };
}
