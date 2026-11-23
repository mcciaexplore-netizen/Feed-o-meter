import { afterEach, describe, expect, it, vi } from "vitest";
import { recordServerTime, resetClockForTests, secondsLeft, serverNow } from "./clock";

describe("server clock", () => {
  afterEach(() => {
    vi.useRealTimers();
    resetClockForTests();
  });

  it("corrects for a phone clock that is 7 s behind", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-12T10:00:00.000Z"));
    const sent = Date.now();
    vi.setSystemTime(sent + 200); // 200 ms round trip
    // server is 7 s ahead of this device
    recordServerTime(new Date(sent + 100 + 7000).toISOString(), sent, Date.now());
    expect(Math.round((serverNow() - Date.now()) / 100) * 100).toBe(7000);
    expect(secondsLeft(new Date(serverNow() + 20_000).toISOString())).toBeCloseTo(20, 1);
  });

  it("never returns negative seconds", () => {
    expect(secondsLeft(new Date(Date.now() - 5000).toISOString())).toBe(0);
    expect(secondsLeft(null)).toBe(0);
  });
});
