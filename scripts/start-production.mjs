/**
 * Starts the app as a real installation. Run by START-APP.bat, or: npm run app:start
 *
 *  - first time: runs the setup (first admin, keys)
 *  - builds the app when the code changed since the last build
 *  - starts it on 0.0.0.0 so phones on the same Wi-Fi can open it, and prints the addresses
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const require = createRequire(path.join(root, "package.json"));

// the product name lives in one place, src/lib/brand.ts: read it from there
const brandFile = fs.readFileSync(path.join(root, "src", "lib", "brand.ts"), "utf8");
const APP = `MCCIA ${/PRODUCT_NAME = "([^"]+)"/.exec(brandFile)?.[1] ?? "app"}`;
process.title = APP; // the title of the window

const say = (s = "") => console.log(s);
const fail = (s) => {
  say(`\n  ${s}\n`);
  process.exit(1);
};

// Node 22.13 or newer: the database is Node's built-in SQLite
const [major, minor] = process.versions.node.split(".").map(Number);
if (major < 22 || (major === 22 && minor < 13))
  fail(`Node.js ${process.versions.node} is too old. Install Node 24 (nodejs.org), then start again.`);
if (!fs.existsSync(path.join(root, "node_modules")))
  fail("The packages are not installed. Run:  npm ci   and then start again.");

const dbFile = path.resolve(root, process.env.MCCIA_DATA_DIR || "data", "mccia.db");
const envFile = path.join(root, ".env.production.local");
const tsx = require.resolve("tsx/cli");
const nextBin = require.resolve("next/dist/bin/next");

function run(label, args, extra = {}) {
  const r = spawnSync(process.execPath, args, {
    stdio: "inherit",
    cwd: root,
    env: { ...process.env, MCCIA_MODE: "production" },
    ...extra,
  });
  if (r.status !== 0) fail(`${label} did not finish (code ${r.status}). Read the message above.`);
}

// 1. first-time setup
if (!fs.existsSync(dbFile) || !fs.existsSync(envFile)) run("The setup", [tsx, "scripts/setup-production.ts"]);

// 2. read the port from the settings file
let port = process.env.PORT || "";
if (!port && fs.existsSync(envFile)) {
  const m = /^MCCIA_PORT=(\d+)\s*$/m.exec(fs.readFileSync(envFile, "utf8"));
  if (m) port = m[1];
}
port ||= "3000";

// 3. build when the code or the settings changed
function newest(p) {
  if (!fs.existsSync(p)) return 0;
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.mtimeMs;
  let t = st.mtimeMs;
  for (const e of fs.readdirSync(p)) t = Math.max(t, newest(path.join(p, e)));
  return t;
}
const builtAt = newest(path.join(root, ".next", "BUILD_ID"));
const changedAt = Math.max(
  ...["src", "public", "package.json", "next.config.ts", ".env.production", ".env.production.local"].map((f) =>
    newest(path.join(root, f)),
  ),
);
if (!builtAt || changedAt > builtAt) {
  say("\n  Building the app (about a minute, only when something changed)...\n");
  run("The build", [nextBin, "build"]);
}

// 4. start, and show the addresses once it answers
say(`\n  Starting ${APP} on port ${port}...\n`);
const child = spawn(process.execPath, [nextBin, "start", "-H", "0.0.0.0", "-p", port], {
  stdio: "inherit",
  cwd: root,
  env: { ...process.env, MCCIA_MODE: "production", NODE_ENV: "production" },
});
child.on("exit", (code) => process.exit(code ?? 0));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));

const lan = Object.values(os.networkInterfaces())
  .flat()
  .filter((a) => a && a.family === "IPv4" && !a.internal)
  .map((a) => a.address);
for (let i = 0; i < 120; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/v1/auth/me`);
    if (res.status > 0) break;
  } catch {
    /* not up yet */
  }
}
say("\n  ============================================================");
say(`  ${APP} is running.\n`);
say(`  Admin sign-in (this PC):   http://localhost:${port}/admin`);
for (const ip of lan) say(`  On the same Wi-Fi:          http://${ip}:${port}/admin`);
say("\n  Participants open the personal links made in the admin screen.");
say("  Leave this window open while people use the app. Press Ctrl+C to stop.");
say("  ============================================================\n");
