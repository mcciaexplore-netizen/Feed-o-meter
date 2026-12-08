import path from "node:path";

/**
 * Which way the built-in backend runs. Set on the server (never a NEXT_PUBLIC_ variable):
 *
 *   MCCIA_MODE=production   a real installation: data in a SQLite database file, an empty start (only the two
 *                            templates and the first admin), hashed passwords, no developer tools, the API at /api/v1.
 *   anything else            local testing: demo data, saved in .mock-data/store.json, the API at /api/mock.
 */
export const isProduction = () => process.env.MCCIA_MODE === "production";

/** Where a production installation keeps its files (database, uploaded images, backups). */
export function dataDir(): string {
  const dir = process.env.MCCIA_DATA_DIR?.trim();
  return dir ? dir : isProduction() ? "data" : ".mock-data";
}

/** An absolute path inside the data folder, e.g. dataPath("mccia.db"). */
export const dataPath = (...parts: string[]) => path.resolve(process.cwd(), dataDir(), ...parts);
