/**
 * Fast local preview for phones: a production build that uses the mock backend, served on your Wi-Fi.
 * Much faster on phones than `npm run dev` (which sends large, unoptimised development code).
 * Local testing only. Same on Windows PowerShell and Mac:  npm run preview:lan
 *
 * Builds into .next-preview so it never mixes with `npm run dev` or a normal `npm run build`.
 */
import { spawn } from "node:child_process";
import os from "node:os";

const port = process.env.PORT || "3000";
const env = {
  ...process.env,
  NEXT_PUBLIC_USE_MOCK: "true",
  NEXT_PUBLIC_REALTIME: "poll",
  PULSE_DIST_DIR: ".next-preview",
};
const npx = process.platform === "win32" ? "npx.cmd" : "npx";

function run(args) {
  return new Promise((resolve, reject) => {
    const p = spawn(npx, args, { env, stdio: "inherit", shell: process.platform === "win32" });
    p.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${args.join(" ")} exited with ${code}`))));
  });
}

const lan = Object.values(os.networkInterfaces())
  .flat()
  .filter((a) => a && a.family === "IPv4" && !a.internal)
  .map((a) => a.address);

await run(["next", "build"]);
console.log(`\nOpen on this computer:  http://localhost:${port}`);
for (const ip of lan) console.log(`Open on your phone:     http://${ip}:${port}   (same Wi-Fi)`);
console.log("Dev tools with sample links:  /dev\n");
await run(["next", "start", "-H", "0.0.0.0", "-p", port]);
