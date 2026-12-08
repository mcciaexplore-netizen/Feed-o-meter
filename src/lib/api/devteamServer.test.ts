/**
 * The server-side forwarder to the Development Team API (proxy mode): what it passes on, what it refuses, and the
 * rate limits. The mock store is replaced by a fresh seed so these tests never touch .mock-data.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_LINKS } from "@/mock/devteam";
import { clearRateLimits } from "@/mock/http";

vi.mock("@/mock/store", async () => {
  const { buildSeed } = await import("@/mock/seed");
  const d = buildSeed();
  return { db: () => d, persist: () => undefined };
});

import { isSecureBase } from "@/lib/secureUrl";
import { handleDevTeam } from "./devteamServer";

const good = DEMO_LINKS.filter((l) => l.scenario === "valid");
let n = 0;
function post(body: unknown, ip = `192.0.2.${++n}`, raw?: string) {
  return new Request("http://localhost/api/devteam/x", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": ip },
    body: raw ?? JSON.stringify(body),
  });
}
const link = (l: (typeof DEMO_LINKS)[number]) => ({
  event_id: l.event_id,
  participant_id: l.participant_id,
  token: l.token,
});

beforeEach(() => {
  clearRateLimits();
  vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "true");
  vi.stubEnv("DEVTEAM_API_BASE_URL", "");
  vi.stubEnv("DEVTEAM_APP_KEY", "");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("with the built-in stand-in", () => {
  it("answers like the Development Team API and sets no-store", async () => {
    const res = await handleDevTeam("validate", post(link(good[0]!)));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toMatchObject({ success: true, valid: true });
  });

  it("refuses bad bodies before anything is forwarded", async () => {
    expect((await handleDevTeam("validate", post({}))).status).toBe(400);
    expect((await handleDevTeam("validate", post(null, "198.51.100.1", "not json"))).status).toBe(400);
    expect((await handleDevTeam("save", post({ ...link(good[1]!), responses: [] }))).status).toBe(400);
    expect((await handleDevTeam("validate", post({ ...link(good[1]!), event_id: "2868" }))).status).toBe(400);
  });

  it("stops guessing: after 30 failed attempts from one address the next is refused, other addresses are fine", async () => {
    const guesser = "203.0.113.50";
    const wrong = { ...link(good[0]!), token: "a-wrong-token-value" };
    for (let i = 0; i < 30; i++) expect((await handleDevTeam("validate", post(wrong, guesser))).status).toBe(403);
    expect((await handleDevTeam("validate", post(wrong, guesser))).status).toBe(429);
    expect((await handleDevTeam("validate", post(link(good[0]!), "203.0.113.51"))).status).toBe(200);
  });

  it("people with good links are never counted: 150 openings from one Wi-Fi address all work", async () => {
    const hall = "203.0.113.77";
    for (let i = 0; i < 150; i++)
      expect((await handleDevTeam("validate", post(link(good[0]!), hall))).status).toBe(200);
  });

  it("is not configured when there is neither their address nor the mock", async () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCK", "false");
    const res = await handleDevTeam("validate", post(link(good[0]!)));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ success: false });
  });
});

describe("with the Development Team's real API address", () => {
  beforeEach(() => vi.stubEnv("DEVTEAM_API_BASE_URL", "https://mcciapune.com/api/feedback/"));

  it("forwards to their endpoint (with the trailing slash), sends the token, and passes their status and body on", async () => {
    const upstream = vi.fn(
      async () => new Response(JSON.stringify({ success: false, valid: false, message: "expired" }), { status: 410 }),
    );
    vi.stubGlobal("fetch", upstream);
    const res = await handleDevTeam("validate", post(link(good[0]!)));
    expect(res.status).toBe(410);
    expect(await res.json()).toEqual({ success: false, valid: false, message: "expired" });
    const [url, init] = upstream.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://mcciapune.com/api/feedback/session/validate/");
    expect(JSON.parse(init.body as string)).toEqual(link(good[0]!));
    expect((init.headers as Record<string, string>)["X-App-Key"]).toBeUndefined();
  });

  it("uses the save endpoint for saving and sends the agreed shared secret when there is one", async () => {
    vi.stubEnv("DEVTEAM_APP_KEY", "shared-secret");
    const upstream = vi.fn(
      async () => new Response(JSON.stringify({ success: true, status: "Completed" }), { status: 200 }),
    );
    vi.stubGlobal("fetch", upstream);
    const body = { ...link(good[0]!), responses: [{ question_id: 1, answer: "Very Good" }] };
    const res = await handleDevTeam("save", post(body));
    expect(res.status).toBe(200);
    const [url, init] = upstream.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://mcciapune.com/api/feedback/response/save/");
    expect((init.headers as Record<string, string>)["X-App-Key"]).toBe("shared-secret");
    expect(JSON.parse(init.body as string).responses).toEqual(body.responses);
  });

  it("says 'could not be reached' when their server is down or sends something that is not JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("down");
      }),
    );
    const down = await handleDevTeam("validate", post(link(good[0]!)));
    expect(down.status).toBe(502);
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("<html>Bad gateway</html>", { status: 200 })),
    );
    const html = await handleDevTeam("validate", post(link(good[0]!)));
    expect(html.status).toBe(502);
    expect(JSON.stringify(await html.json())).not.toContain("Bad gateway"); // their page is not passed on
  });

  it("refuses an address that is not https, so a token is never sent in the clear", async () => {
    vi.stubEnv("DEVTEAM_API_BASE_URL", "http://mcciapune.com/api/feedback");
    const upstream = vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 }));
    vi.stubGlobal("fetch", upstream);
    const res = await handleDevTeam("validate", post(link(good[0]!)));
    expect(res.status).toBe(503);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("accepts https, and plain http only for this PC", () => {
    expect(isSecureBase("https://mcciapune.com/api/feedback")).toBe(true);
    expect(isSecureBase("http://localhost:8000/api/feedback")).toBe(true);
    expect(isSecureBase("http://127.0.0.1:8000")).toBe(true);
    expect(isSecureBase("http://mcciapune.com/api/feedback")).toBe(false);
    expect(isSecureBase("http://localhost.evil.com")).toBe(false);
    expect(isSecureBase("mcciapune.com/api/feedback")).toBe(false);
  });

  it("never writes the token or the answers anywhere it can be read", async () => {
    const spy = vi.spyOn(console, "log");
    const errors = vi.spyOn(console, "error");
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ success: true }), { status: 200 })),
    );
    await handleDevTeam("save", post({ ...link(good[0]!), responses: [{ question_id: 1, answer: "private words" }] }));
    for (const call of [...spy.mock.calls, ...errors.mock.calls])
      expect(JSON.stringify(call)).not.toMatch(/demo-valid-token|private words/);
    spy.mockRestore();
    errors.mockRestore();
  });
});
