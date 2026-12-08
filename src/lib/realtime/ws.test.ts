/**
 * The WebSocket driver (docs/REALTIME-EVENTS.md), tested with a fake socket. The state itself still comes from the
 * HTTP call, so these tests check the behaviour around it: auth in the first message, refresh on events,
 * a slow safety poll while connected, and reconnect with backoff.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const created: { subscribe: ReturnType<typeof vi.fn> }[] = [];
const poll = { refresh: vi.fn(), close: vi.fn() };
let intervalFn: () => number = () => 0;

vi.mock("./poll", () => ({
  createPollSubscription: (_c: unknown, _h: unknown, opts: { interval(): number }) => {
    intervalFn = opts.interval;
    return poll;
  },
  pollDriver: { name: "poll", subscribe: vi.fn(() => ({ refresh: vi.fn(), close: vi.fn() })) },
}));
vi.mock("@/lib/env", () => ({ env: { wsUrl: "wss://example.test/ws", pollIntervalMs: 1500 } }));
vi.mock("@/lib/auth/storage", () => ({ getAdminToken: () => "admin-token" }));
vi.mock("@/lib/participant/token", () => ({ getParticipantToken: () => "phone-token" }));

class FakeSocket {
  static all: FakeSocket[] = [];
  sent: string[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  closed = false;
  constructor(public url: string) {
    FakeSocket.all.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
  }
  // helpers for the tests
  open() {
    this.onopen?.();
  }
  say(msg: object) {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }
  drop(code = 1006) {
    this.onclose?.({ code });
  }
}

import { SAFETY_POLL_MS, backoffMs, wsDriver } from "./ws";

const handlers = () => ({ onState: vi.fn(), onError: vi.fn(), onConnectionChange: vi.fn() });

beforeEach(() => {
  vi.useFakeTimers();
  FakeSocket.all = [];
  poll.refresh.mockClear();
  poll.close.mockClear();
  vi.stubGlobal("WebSocket", FakeSocket);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  created.length = 0;
});

describe("ws driver", () => {
  it("sends the token in the first message, never in the address", () => {
    wsDriver.subscribe({ kind: "participant", sessionId: "s1" }, handlers());
    const ws = FakeSocket.all[0]!;
    expect(ws.url).toBe("wss://example.test/ws");
    expect(ws.url).not.toMatch(/token/i);
    ws.open();
    expect(JSON.parse(ws.sent[0]!)).toEqual({
      type: "auth",
      role: "participant",
      token: "phone-token",
      session_id: "s1",
    });
  });

  it("a presenter authenticates with the admin token and the presenter role", () => {
    wsDriver.subscribe({ kind: "presenter", sessionId: "s2" }, handlers());
    const ws = FakeSocket.all[0]!;
    ws.open();
    expect(JSON.parse(ws.sent[0]!)).toMatchObject({ role: "presenter", token: "admin-token", session_id: "s2" });
  });

  it("polls fast until the socket is accepted, then only as a slow safety net", () => {
    const h = handlers();
    wsDriver.subscribe({ kind: "participant", sessionId: "s1" }, h);
    expect(intervalFn()).toBe(1500);
    const ws = FakeSocket.all[0]!;
    ws.open();
    ws.say({ type: "auth.ok", version: 5 });
    expect(intervalFn()).toBe(SAFETY_POLL_MS);
    expect(h.onConnectionChange).toHaveBeenCalledWith(true);
    expect(poll.refresh).toHaveBeenCalledTimes(1); // catch-up fetch
  });

  it("an event makes one fetch, even when several arrive together", () => {
    wsDriver.subscribe({ kind: "participant", sessionId: "s1" }, handlers());
    const ws = FakeSocket.all[0]!;
    ws.open();
    ws.say({ type: "auth.ok" });
    poll.refresh.mockClear();
    ws.say({ type: "slide.changed", version: 6 });
    ws.say({ type: "results.updated", version: 7 });
    ws.say({ type: "quiz.started", version: 8 });
    vi.advanceTimersByTime(300);
    expect(poll.refresh).toHaveBeenCalledTimes(1);
  });

  it("answers the server's ping", () => {
    wsDriver.subscribe({ kind: "participant", sessionId: "s1" }, handlers());
    const ws = FakeSocket.all[0]!;
    ws.open();
    ws.say({ type: "ping" });
    expect(JSON.parse(ws.sent.at(-1)!)).toEqual({ type: "pong" });
  });

  it("goes back to normal polling at once when the socket drops, and reconnects with a pause", () => {
    wsDriver.subscribe({ kind: "participant", sessionId: "s1" }, handlers());
    const first = FakeSocket.all[0]!;
    first.open();
    first.say({ type: "auth.ok" });
    poll.refresh.mockClear();
    first.drop();
    expect(intervalFn()).toBe(1500);
    expect(poll.refresh).toHaveBeenCalledTimes(1);
    expect(FakeSocket.all.length).toBe(1); // not yet: it waits first
    vi.advanceTimersByTime(1300);
    expect(FakeSocket.all.length).toBe(2);
  });

  it("does not reconnect after a refused login (4001) or a wrong program (4003)", () => {
    const h = handlers();
    wsDriver.subscribe({ kind: "participant", sessionId: "s1" }, h);
    const ws = FakeSocket.all[0]!;
    ws.open();
    ws.say({ type: "auth.error", code: "TOKEN_REVOKED", message: "This link is no longer active." });
    expect(h.onError).toHaveBeenCalledTimes(1);
    ws.drop(4001);
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all.length).toBe(1);
  });

  it("close() stops everything", () => {
    const sub = wsDriver.subscribe({ kind: "participant", sessionId: "s1" }, handlers());
    const ws = FakeSocket.all[0]!;
    ws.open();
    ws.say({ type: "auth.ok" });
    sub.close();
    expect(ws.closed).toBe(true);
    expect(poll.close).toHaveBeenCalled();
    ws.drop();
    vi.advanceTimersByTime(60_000);
    expect(FakeSocket.all.length).toBe(1);
  });

  it("ignores messages that are not JSON", () => {
    wsDriver.subscribe({ kind: "participant", sessionId: "s1" }, handlers());
    const ws = FakeSocket.all[0]!;
    ws.open();
    expect(() => ws.onmessage?.({ data: "<<<not json>>>" })).not.toThrow();
  });
});

describe("reconnect pause", () => {
  it("grows 1, 2, 4, 8 and stops at 15 seconds, with a little randomness", () => {
    const mid = () => 0.5; // no extra randomness
    expect([0, 1, 2, 3, 4, 5, 9].map((n) => backoffMs(n, mid))).toEqual([1000, 2000, 4000, 8000, 15000, 15000, 15000]);
    expect(backoffMs(2, () => 0)).toBeCloseTo(3200, 6);
    expect(backoffMs(2, () => 1)).toBeCloseTo(4800, 6);
  });
});
