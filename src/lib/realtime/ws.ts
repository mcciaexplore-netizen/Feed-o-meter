import { pollDriver } from "./poll";
import type { RealtimeDriver } from "./types";

/**
 * WebSocket driver, following docs/REALTIME-EVENTS.md. Implemented in phase 6.
 * Until then it falls back to polling so NEXT_PUBLIC_REALTIME=ws never breaks the app.
 */
export const wsDriver: RealtimeDriver = {
  name: "ws",
  subscribe(channel, handlers) {
    if (process.env.NODE_ENV !== "production") console.warn("[realtime] ws driver arrives in phase 6, using poll");
    return pollDriver.subscribe(channel, handlers);
  },
};
