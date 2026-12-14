import fs from "node:fs";
import { MOCK_SCHEMA_VERSION, type MockDb } from "./db";
import { dataPath, isProduction } from "./mode";
import { buildProductionSeed, firstAdminFromEnv } from "./productionSeed";
import { buildSeed } from "./seed";
import { remoteStore } from "./remoteStore";
import { openSqlite, type SqliteStore } from "./sqlite";

/**
 * The app's data, kept in memory and saved so it survives restarts. Two ways of saving:
 *
 *  - production (MCCIA_MODE=production): a SQLite database file, data/mccia.db, written within 0.3 s of a change
 *    (src/mock/sqlite.ts). A daily backup copy is made. This is the real thing.
 *  - local testing (the default): .mock-data/store.json with demo data, written within a second. Throwaway.
 *
 * Kept on globalThis so hot reloads and different route handler modules share one copy.
 */
type Holder = {
  db: MockDb | null;
  saveTimer: ReturnType<typeof setTimeout> | null;
  sqlite: SqliteStore | null;
  exitHooked: boolean;
};
const g = globalThis as unknown as { __mcciaPulseMock?: Holder };
const holder: Holder = (g.__mcciaPulseMock ??= { db: null, saveTimer: null, sqlite: null, exitHooked: false });

const storesInSqlite = () => isProduction() || process.env.MCCIA_STORAGE === "sqlite";
const jsonFile = () => dataPath("store.json");

function load(): MockDb {
  if (storesInSqlite()) {
    const store = openSqlite(dataPath("mccia.db"), () =>
      isProduction() ? buildProductionSeed(firstAdminFromEnv()) : buildSeed(),
    );
    holder.sqlite = store;
    hookExit();
    try {
      const made = store.backup();
      if (made) console.log(`[mccia] backup saved: ${made}`);
    } catch (err) {
      console.error("[mccia] could not make today's backup", err);
    }
    return store.data;
  }
  try {
    if (fs.existsSync(jsonFile())) {
      const parsed = JSON.parse(fs.readFileSync(jsonFile(), "utf8")) as MockDb;
      // records added after this file was saved start as empty lists (nothing is lost, nothing needs a new version)
      parsed.event_feedback_stats ??= [];
      if (parsed.schema_version === MOCK_SCHEMA_VERSION) return parsed;
      console.warn("[mock] store.json is from an older version, reseeding");
    }
  } catch (err) {
    console.warn("[mock] could not read store.json, reseeding", err);
  }
  const fresh = buildSeed();
  writeNow(fresh);
  return fresh;
}

/** Returns true when the data is safely written. */
function writeNow(db: MockDb): boolean {
  try {
    if (holder.sqlite) {
      holder.sqlite.save(db);
      return true;
    }
    const file = jsonFile();
    fs.mkdirSync(dataPath(), { recursive: true });
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, file);
    return true;
  } catch (err) {
    console.error("[mccia] could not save the data", err);
    return false;
  }
}

/** On a normal stop (Ctrl+C, restart), write what is still waiting, so the last answers are not lost. */
function hookExit() {
  if (holder.exitHooked) return;
  holder.exitHooked = true;
  process.on("exit", () => {
    if (holder.db && holder.sqlite) {
      writeNow(holder.db);
      try {
        holder.sqlite.close();
      } catch {
        /* closing twice is harmless */
      }
    }
  });
}

export function db(): MockDb {
  // after a hot reload the in-memory copy can be older than the code: start again from a fresh seed (test data only)
  if (holder.db && !holder.sqlite && holder.db.schema_version !== MOCK_SCHEMA_VERSION) holder.db = null;
  if (!holder.db) holder.db = load();
  return holder.db;
}

/** Save soon (a database write at most every 0.3 s; the test file at most every second). Call after any change. */
export function persist() {
  if (remoteStore()) return; // on Vercel each request saves its own copy (remoteStore.ts)
  if (holder.saveTimer) return;
  holder.saveTimer = setTimeout(
    () => {
      holder.saveTimer = null;
      if (!holder.db) return;
      if (!writeNow(holder.db)) {
        // the disk was busy or full: keep the data in memory and try again, so nothing is dropped
        holder.saveTimer = setTimeout(() => {
          holder.saveTimer = null;
          persist();
        }, 3000);
        return;
      }
      if (holder.sqlite) {
        try {
          holder.sqlite.backup(); // one copy a day, made on the first save after midnight (India time)
        } catch (err) {
          console.error("[mccia] could not make today's backup", err);
        }
      }
    },
    holder.sqlite ? 300 : 1000,
  );
}

/** Local testing only: throw everything away and start from the demo data again. */
export function resetStore(): MockDb {
  if (isProduction()) throw new Error("resetStore is not available in production");
  if (holder.saveTimer) clearTimeout(holder.saveTimer);
  holder.saveTimer = null;
  holder.db = buildSeed();
  writeNow(holder.db);
  return holder.db;
}
