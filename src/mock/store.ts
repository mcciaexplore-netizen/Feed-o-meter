import fs from "node:fs";
import path from "node:path";
import { MOCK_SCHEMA_VERSION, type MockDb } from "./db";
import { buildSeed } from "./seed";

/**
 * In-memory store, saved to .mock-data/store.json so data survives dev server restarts.
 * Kept on globalThis so hot reloads and different route handler modules share one copy.
 */
const DATA_DIR = path.join(process.cwd(), ".mock-data");
const DATA_FILE = path.join(DATA_DIR, "store.json");

type Holder = { db: MockDb | null; saveTimer: ReturnType<typeof setTimeout> | null };
const g = globalThis as unknown as { __mcciaPulseMock?: Holder };
const holder: Holder = (g.__mcciaPulseMock ??= { db: null, saveTimer: null });

function load(): MockDb {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")) as MockDb;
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

function writeNow(db: MockDb) {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DATA_FILE);
  } catch (err) {
    console.error("[mock] could not save store.json", err);
  }
}

export function db(): MockDb {
  if (!holder.db) holder.db = load();
  return holder.db;
}

/** Save soon (throttled: at most one write per second). Call after any change. */
export function persist() {
  if (holder.saveTimer) return;
  holder.saveTimer = setTimeout(() => {
    holder.saveTimer = null;
    if (holder.db) writeNow(holder.db);
  }, 1000);
}

export function resetStore(): MockDb {
  if (holder.saveTimer) clearTimeout(holder.saveTimer);
  holder.saveTimer = null;
  holder.db = buildSeed();
  writeNow(holder.db);
  return holder.db;
}
