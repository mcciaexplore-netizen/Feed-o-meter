import { participantApi, sessionsApi } from "@/lib/api";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import { recordServerTime } from "./clock";
import type { Channel, RealtimeDriver, StateFor, SubscribeHandlers, Subscription } from "./types";

/**
 * Poll driver: calls the live-state endpoint every 1.5 to 2 seconds.
 * Slows down to every 5 s while the tab is hidden, and backs off on errors (max 10 s).
 */
export const pollDriver: RealtimeDriver = {
  name: "poll",
  subscribe<C extends Channel>(channel: C, h: SubscribeHandlers<StateFor<C>>): Subscription {
    let closed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let inFlight: AbortController | null = null;
    let failures = 0;
    let online = true;
    let lastVersion = -1;

    const fetchOnce = () =>
      channel.kind === "presenter"
        ? sessionsApi.live(channel.sessionId, inFlight!.signal)
        : participantApi.state(channel.sessionId, inFlight!.signal);

    const schedule = (ms: number) => {
      if (closed) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(tick, ms);
    };

    const nextDelay = () => {
      if (failures > 0) return Math.min(10_000, env.pollIntervalMs * 2 ** Math.min(failures, 3));
      if (typeof document !== "undefined" && document.hidden) return 5000;
      return env.pollIntervalMs;
    };

    async function tick() {
      if (closed) return;
      inFlight?.abort();
      inFlight = new AbortController();
      const sent = Date.now();
      try {
        const state = (await fetchOnce()) as StateFor<C>;
        recordServerTime(state.server_now, sent, Date.now());
        failures = 0;
        if (!online) {
          online = true;
          h.onConnectionChange?.(true);
        }
        // Phones: skip states whose version did not change, unless a quiz timer is running (countdown sync).
        // Presenter screens: always pass on (online count changes without a version bump).
        const running = state.slide_state?.quiz_status === "running";
        if (channel.kind === "presenter" || running || state.version !== lastVersion) {
          lastVersion = state.version;
          h.onState(state);
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        failures += 1;
        lastVersion = -1; // after an error, always deliver the next good state (clears the error on screen)
        if (err instanceof ApiError) {
          if (err.isNetwork && online) {
            online = false;
            h.onConnectionChange?.(false);
          }
          h.onError?.(err);
        }
      } finally {
        schedule(nextDelay());
      }
    }

    const onVisibility = () => {
      if (!document.hidden) schedule(0);
    };
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", onVisibility);
    schedule(0);

    return {
      refresh: () => schedule(0),
      close: () => {
        closed = true;
        if (timer) clearTimeout(timer);
        inFlight?.abort();
        if (typeof document !== "undefined") document.removeEventListener("visibilitychange", onVisibility);
      },
    };
  },
};
