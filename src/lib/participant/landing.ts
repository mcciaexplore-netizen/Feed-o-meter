/**
 * Where a personal link (/p/{token}) takes the person. The aim: tap the link, land on the questions, with no list to
 * choose from. Rules, in order:
 *  1. Only sessions that are open now, or are live and about to open (the page then says "Opens at …"), count.
 *  2. Sessions the person has not finished come first. If exactly one is left, go there.
 *  3. Several left: go to the one self-paced feedback form if there is exactly one (a quiz needs the presenter, so
 *     the feedback form is what people expect when they tap their link).
 *  4. Nothing left to do but exactly one session (already finished): go there, it shows the thank-you.
 *  5. Otherwise return null: the page shows the short list.
 */
export interface LandingSession {
  id: string;
  pace_mode: "presenter" | "audience";
  status: "draft" | "live" | "closed";
  opens_at: string | null;
  closes_at: string | null;
  is_open: boolean;
  completed: boolean;
}

/** Live, but its opening time is still ahead (and it has not already closed). */
function isUpcoming(s: LandingSession, now: number): boolean {
  if (s.is_open || s.status !== "live" || !s.opens_at) return false;
  if (new Date(s.opens_at).getTime() <= now) return false;
  return !s.closes_at || new Date(s.closes_at).getTime() >= now;
}

export function sessionToOpen(sessions: LandingSession[], now = Date.now()): string | null {
  const reachable = sessions.filter((s) => s.is_open || isUpcoming(s, now));
  const todo = reachable.filter((s) => !s.completed);
  if (todo.length === 1) return todo[0]!.id;
  if (todo.length > 1) {
    const feedback = todo.filter((s) => s.pace_mode === "audience");
    return feedback.length === 1 ? feedback[0]!.id : null;
  }
  return reachable.length === 1 ? reachable[0]!.id : null;
}
