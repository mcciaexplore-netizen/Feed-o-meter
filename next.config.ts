import os from "node:os";
import type { NextConfig } from "next";

/** LAN IPv4 addresses, so phones on the same Wi-Fi can use the dev server. */
function lanHosts(): string[] {
  const out: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const a of list ?? []) if (a.family === "IPv4" && !a.internal) out.push(a.address);
  }
  return out;
}

const nextConfig: NextConfig = {
  // `npm run preview:lan` builds into its own folder so it never mixes with dev or normal builds
  distDir: process.env.PULSE_DIST_DIR || ".next",
  cacheComponents: true,
  partialPrefetching: true,
  allowedDevOrigins: lanHosts(),
  // keep the dev badge away from the admin sidebar's Sign out button
  devIndicators: { position: "bottom-right" },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // personal links carry a secret in the address: never pass it on to another site
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
    ];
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
