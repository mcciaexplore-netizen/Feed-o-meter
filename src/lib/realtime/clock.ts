/**
 * Server clock. Quiz countdowns use server time: each live-state response includes server_now,
 * and we keep the offset between the server clock and this device's clock.
 *
 * offset = server_now - midpoint(request sent, response received)
 * The sample with the shortest round trip wins (least network noise).
 */
let offsetMs = 0;
let bestRtt = Number.POSITIVE_INFINITY;
let samples = 0;

export function recordServerTime(serverNowIso: string, sentAtMs: number, receivedAtMs: number) {
  const server = Date.parse(serverNowIso);
  if (!Number.isFinite(server)) return;
  const rtt = Math.max(0, receivedAtMs - sentAtMs);
  samples += 1;
  // Re-accept occasionally so a device clock change (or sleep) is picked up.
  if (rtt <= bestRtt * 1.5 || samples % 20 === 0) {
    bestRtt = Math.min(bestRtt, rtt);
    offsetMs = server - (sentAtMs + rtt / 2);
  }
}

/** Current time on the server clock, in ms. */
export function serverNow(): number {
  return Date.now() + offsetMs;
}

export function clockOffsetMs() {
  return offsetMs;
}

/** Seconds left until an ISO deadline on the server clock (never negative). */
export function secondsLeft(endsAtIso: string | null | undefined): number {
  if (!endsAtIso) return 0;
  return Math.max(0, (Date.parse(endsAtIso) - serverNow()) / 1000);
}

export function resetClockForTests() {
  offsetMs = 0;
  bestRtt = Number.POSITIVE_INFINITY;
  samples = 0;
}
