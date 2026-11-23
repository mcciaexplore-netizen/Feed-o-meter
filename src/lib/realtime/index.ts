/**
 * Realtime entry point. Screens use `realtime.subscribe(...)` and never care which driver runs.
 * Driver chosen by NEXT_PUBLIC_REALTIME=poll|ws (default poll; mock mode always polls).
 */
import { env } from "@/lib/env";
import { pollDriver } from "./poll";
import { wsDriver } from "./ws";
import type { RealtimeDriver } from "./types";

export const realtime: RealtimeDriver = env.useMock || env.realtime !== "ws" ? pollDriver : wsDriver;

export * from "./types";
export { serverNow, secondsLeft, clockOffsetMs } from "./clock";
