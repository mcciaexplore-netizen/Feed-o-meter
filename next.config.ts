import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { NextConfig } from "next";

/** LAN IPv4 addresses, so phones on the same Wi-Fi can use the dev server. */
function lanHosts(): string[] {
  const out: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) out.push(a.address);
  }
  return out;
}

/** Use the MCCIA logo when public/brand/mccia-logo.svg exists (restart the dev server after adding it). */
const hasLogo = fs.existsSync(path.join(process.cwd(), "public", "brand", "mccia-logo.svg"));

const nextConfig: NextConfig = {
  // `npm run preview:lan` builds into its own folder so it never mixes with dev or normal builds
  distDir: process.env.PULSE_DIST_DIR || ".next",
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: lanHosts(),
  // keep the dev badge away from the admin sidebar's Sign out button
  devIndicators: { position: "bottom-right" },
  env: {
    NEXT_PUBLIC_HAS_LOGO: hasLogo ? "true" : "",
  },
  turbopack: {
    // pin the project root (a package-lock.json higher up the folder tree would otherwise confuse it)
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
