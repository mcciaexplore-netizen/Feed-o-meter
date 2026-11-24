/**
 * Same-browser sync between the presenter view and the projector window: after a control action, the
 * window that acted tells the others to refresh at once instead of waiting for the next poll.
 * (Across devices, the server state is the source of truth; this only makes it feel instant.)
 */
const name = (sessionId: string) => `pulse-session-${sessionId}`;

export function announceChange(sessionId: string) {
  if (typeof BroadcastChannel === "undefined") return;
  const ch = new BroadcastChannel(name(sessionId));
  ch.postMessage({ type: "changed", at: Date.now() });
  ch.close();
}

export function onRemoteChange(sessionId: string, cb: () => void): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const ch = new BroadcastChannel(name(sessionId));
  ch.onmessage = () => cb();
  return () => ch.close();
}
