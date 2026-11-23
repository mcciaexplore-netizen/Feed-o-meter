/** Mock-only developer endpoints (Dev tools page). Not part of the API contract. */
import type { DevInfo } from "@/mock/handlers/dev";

export type { DevInfo };

export async function getDevInfo(): Promise<DevInfo> {
  const res = await fetch("/api/mock/_dev/info", { cache: "no-store" });
  if (!res.ok) throw new Error("Dev tools are only available in mock mode.");
  return (await res.json()) as DevInfo;
}

export async function resetSeed(): Promise<{ ok: true; seeded_at: string }> {
  const res = await fetch("/api/mock/_dev/reset", { method: "POST" });
  if (!res.ok) throw new Error("Reset failed.");
  return (await res.json()) as { ok: true; seeded_at: string };
}
