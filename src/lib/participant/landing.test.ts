import { describe, expect, it } from "vitest";
import { sessionToOpen, type LandingSession } from "./landing";

const NOW = Date.parse("2026-12-11T10:00:00Z");
const s = (id: string, over: Partial<LandingSession> = {}): LandingSession => ({
  id,
  pace_mode: "audience",
  status: "live",
  opens_at: null,
  closes_at: null,
  is_open: true,
  completed: false,
  ...over,
});
const closed = (id: string) => s(id, { status: "closed", is_open: false });
const pick = (list: LandingSession[]) => sessionToOpen(list, NOW);

describe("where a personal link takes the person", () => {
  it("goes straight to the only open session", () => {
    expect(pick([s("fb")])).toBe("fb");
    expect(pick([s("fb"), closed("old")])).toBe("fb");
  });

  it("goes to the session still to do when others are finished", () => {
    expect(pick([s("done", { completed: true }), s("todo")])).toBe("todo");
  });

  it("prefers the one self-paced feedback form over a live quiz", () => {
    expect(pick([s("quiz", { pace_mode: "presenter" }), s("fb")])).toBe("fb");
  });

  it("shows the thank-you of a finished session when it is the only open one", () => {
    expect(pick([s("fb", { completed: true })])).toBe("fb");
  });

  it("opens a session that is live but not open yet, so the person sees 'Opens at …'", () => {
    const later = s("later", { is_open: false, opens_at: "2026-12-11T12:00:00Z" });
    expect(pick([later])).toBe("later");
    // a session whose time has passed and is now closed is not offered
    expect(pick([s("gone", { is_open: false, opens_at: "2026-12-11T08:00:00Z", status: "closed" })])).toBeNull();
    // opens in the future but already past its closing time: not offered
    expect(
      pick([s("odd", { is_open: false, opens_at: "2026-12-11T12:00:00Z", closes_at: "2026-12-11T09:00:00Z" })]),
    ).toBeNull();
  });

  it("shows the list only when the choice is really unclear, or nothing is open", () => {
    expect(pick([s("a"), s("b")])).toBeNull();
    expect(pick([s("a", { pace_mode: "presenter" }), s("b", { pace_mode: "presenter" })])).toBeNull();
    expect(pick([s("a", { completed: true }), s("b", { completed: true })])).toBeNull();
    expect(pick([closed("old")])).toBeNull();
    expect(pick([])).toBeNull();
  });
});
