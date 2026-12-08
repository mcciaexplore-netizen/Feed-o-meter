/**
 * WebSocket driver, following docs/REALTIME-EVENTS.md.
 *
 * How it works: the socket only carries small "something changed" events. Whenever one arrives, the driver fetches the
 * full state with the same HTTP call the poll driver uses (so there is one source of truth, one set of rules about what
 * a phone may see, and nothing to get out of step). While the socket is connected, the regular poll slows down to a
 * safety net; while it is down (or never opens), the app polls at the normal pace. So `NEXT_PUBLIC_REALTIME=ws` can
 * never leave a screen without updates.
 *
 * Auth goes in the FIRST message after connecting (never in the URL, where proxies would log it):
 *   { type: "auth", role: "presenter" | "participant", token, session_id }
 * Over the socket the client only sends `auth` and `pong`. All actions stay on the HTTP API.
 */
import { ApiError } from "@/lib/api/errors";
import { getAdminToken } from "@/lib/auth/storage";
import { env } from "@/lib/env";
import { getParticipantToken } from "@/lib/participant/token";
import { createPollSubscription, pollDriver } from "./poll";
import type { RealtimeDriver } from "./types";

/** While the socket is connected the poll is only a safety net. */
export const SAFETY_POLL_MS = 20_000;
/** Events that arrive in a burst cause one fetch, not many. */
const COALESCE_MS = 120;
/** Reconnect pauses: 1, 2, 4, 8, then 15 s at most, with some randomness so phones do not all return at once. */
export const backoffMs = (attempt: number, random = Math.random) =>
  Math.min(15_000, 1000 * 2 ** Math.min(attempt, 4)) * (0.8 + random() * 0.4);

export const wsDriver: RealtimeDriver = {
  name: "ws",
  subscribe(channel, h) {
    if (!env.wsUrl || typeof WebSocket === "undefined") {
      if (process.env.NODE_ENV !== "production") console.warn("[realtime] no NEXT_PUBLIC_WS_URL, using poll");
      return pollDriver.subscribe(channel, h);
    }
    let connected = false;
    let closed = false;
    let attempt = 0;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const poll = createPollSubscription(channel, h, {
      interval: () => (connected ? SAFETY_POLL_MS : env.pollIntervalMs),
    });
    const fetchSoon = () => {
      if (refreshTimer) return;
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        poll.refresh();
      }, COALESCE_MS);
    };
    const retryLater = () => {
      if (closed || reconnectTimer) return;
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, backoffMs(attempt++));
    };

    function connect() {
      if (closed) return;
      const token = channel.kind === "presenter" ? getAdminToken() : getParticipantToken();
      if (!token) return retryLater(); // not signed in yet or storage blocked: polling carries on
      let ws: WebSocket;
      try {
        ws = new WebSocket(env.wsUrl);
      } catch {
        return retryLater();
      }
      socket = ws;
      ws.onopen = () =>
        ws.send(
          JSON.stringify({
            type: "auth",
            role: channel.kind === "presenter" ? "presenter" : "participant",
            token,
            session_id: channel.sessionId,
          }),
        );
      ws.onmessage = (ev) => {
        let msg: { type?: string; code?: string; message?: string };
        try {
          msg = JSON.parse(String(ev.data));
        } catch {
          return;
        }
        switch (msg.type) {
          case "auth.ok":
            connected = true;
            attempt = 0;
            h.onConnectionChange?.(true);
            poll.refresh(); // catch up on anything that happened while the socket was down
            return;
          case "auth.error":
            // same codes as the HTTP API; the poll will surface the same error, so there is no point in reconnecting
            h.onError?.(new ApiError((msg.code ?? "UNAUTHORIZED") as never, msg.message ?? "Not allowed", 401));
            return;
          case "ping":
            ws.send(JSON.stringify({ type: "pong" }));
            return;
          default:
            fetchSoon(); // session.updated, slide.changed, results.updated, quiz.started, quiz.ended, ...
        }
      };
      ws.onclose = (e) => {
        if (socket === ws) socket = null;
        const wasConnected = connected;
        connected = false;
        if (wasConnected) poll.refresh(); // back to the normal pace straight away
        // 4001 = not authenticated, 4003 = not in this program: trying again cannot help
        if (!closed && e.code !== 4001 && e.code !== 4003) retryLater();
      };
      ws.onerror = () => {
        /* onclose follows; the poll keeps the screen up to date meanwhile */
      };
    }
    connect();

    return {
      refresh: () => poll.refresh(),
      close: () => {
        closed = true;
        if (reconnectTimer) clearTimeout(reconnectTimer);
        if (refreshTimer) clearTimeout(refreshTimer);
        socket?.close();
        poll.close();
      },
    };
  },
};
