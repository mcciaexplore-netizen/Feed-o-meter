/**
 * Environment variables (documented in .env.example). NEXT_PUBLIC_* are inlined at build time,
 * so they must be read with literal property names.
 */
export type RealtimeDriver = "poll" | "ws";

export const env = {
  /** Real backend base URL, e.g. https://api.pulse.example.org/v1. Ignored in mock mode. */
  apiBaseUrl: (process.env.NEXT_PUBLIC_API_BASE_URL ?? "").replace(/\/$/, ""),
  useMock: process.env.NEXT_PUBLIC_USE_MOCK === "true",
  realtime: (process.env.NEXT_PUBLIC_REALTIME === "ws" ? "ws" : "poll") as RealtimeDriver,
  /** WebSocket URL for the ws driver, e.g. wss://api.pulse.example.org/ws */
  wsUrl: process.env.NEXT_PUBLIC_WS_URL ?? "",
  pollIntervalMs: clamp(Number(process.env.NEXT_PUBLIC_POLL_INTERVAL_MS ?? 1500), 1000, 5000),
  /** Public base URL of this app, used for join URL and QR codes. Falls back to window.location.origin. */
  appBaseUrl: (process.env.NEXT_PUBLIC_APP_BASE_URL ?? "").replace(/\/$/, ""),
  /** Short join URL shown on the projector, e.g. pulse.mccia.org.in/join */
  joinDisplayUrl: process.env.NEXT_PUBLIC_JOIN_DISPLAY_URL ?? "",
  /**
   * How the feedback page reaches the Development Team APIs (docs/DEVTEAM-INTEGRATION.md):
   *  proxy  = this app's own server forwards the call (no CORS needed). Default.
   *  direct = the browser calls them, so they must allow this app's domain in CORS.
   */
  devTeamMode: (process.env.NEXT_PUBLIC_DEVTEAM_API_MODE === "direct" ? "direct" : "proxy") as "proxy" | "direct",
  /** Browser-side base URL for "direct" mode, e.g. https://mcciapune.com/api/feedback */
  devTeamDirectBase: (process.env.NEXT_PUBLIC_DEVTEAM_API_BASE_URL ?? "").replace(/\/$/, ""),
};

function clamp(n: number, min: number, max: number) {
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}

export function isMockEnabled() {
  return process.env.NEXT_PUBLIC_USE_MOCK === "true";
}

/** Base URL that API calls go to. */
export function apiBase(): string {
  return env.useMock ? "/api/mock" : env.apiBaseUrl;
}
