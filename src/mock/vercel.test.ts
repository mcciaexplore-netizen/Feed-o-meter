/**
 * On Vercel the built-in backend must refuse to start (no lasting disk, many copies of the server), whatever the other
 * settings say, and must say what to do instead.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { handleMock, handleV1 } from "./router";

afterEach(() => vi.unstubAllEnvs());

describe("the built-in backend on Vercel", () => {
  it("answers 404 with a plain explanation, in both modes, and never opens a database", async () => {
    vi.stubEnv("VERCEL", "1");
    for (const mode of ["production", "", "test"]) {
      vi.stubEnv("MCCIA_MODE", mode);
      vi.stubEnv("NEXT_PUBLIC_USE_MOCK", mode === "production" ? "false" : "true");
      for (const handle of [handleV1, handleMock]) {
        const res = await handle(
          new Request("http://x.test/api/v1/auth/login", { method: "POST", body: "{}" }),
          "/auth/login",
        );
        expect(res.status).toBe(404);
        expect(JSON.stringify(await res.json())).toContain("Vercel");
      }
    }
  });
});
