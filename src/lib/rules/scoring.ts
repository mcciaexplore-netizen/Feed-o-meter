/**
 * Quiz scoring. Calculated by the backend only, never trusted from the phone.
 *
 * Correct answer received within the time limit (+1 s grace):
 *   speed bonus on:  points = round_half_up(500 + 500 * (1 - t / L))   t = response time, L = time limit (both ms),
 *                    t capped at L, so an answer in the grace second scores 500
 *   speed bonus off: points = 1000
 * Wrong, late or no answer: 0. points_enabled = false: always 0 (correctness is still stored).
 *
 * Implemented with INTEGER arithmetic only:  points = floor((1000 * (2L - t) + L) / (2L))
 * This equals round_half_up of the formula above exactly (.5 always rounds up), with no floating point,
 * so every language gets the same answer. Floating-point versions can be off by one on .5 cases
 * (e.g. 500*(2 - t/L) gives 871.4999... instead of 871.5 for t = 1285 ms, L = 5 s).
 *
 * response_time = server receive time - quiz_started_at (milliseconds).
 */
export const QUIZ_GRACE_MS = 1000;

export interface ScoreInput {
  isCorrect: boolean;
  responseTimeMs: number;
  timeLimitSec: number;
  pointsEnabled: boolean;
  speedBonus: boolean;
}

export function quizPoints({ isCorrect, responseTimeMs, timeLimitSec, pointsEnabled, speedBonus }: ScoreInput): number {
  if (!pointsEnabled || !isCorrect) return 0;
  const L = Math.round(timeLimitSec * 1000);
  const ms = Math.round(responseTimeMs);
  if (ms > L + QUIZ_GRACE_MS) return 0;
  if (!speedBonus) return 1000;
  const t = Math.min(Math.max(ms, 0), L);
  return Math.floor((1000 * (2 * L - t) + L) / (2 * L));
}

/** Is an answer accepted? Rejected when received after ends_at + grace. */
export function isWithinQuizTime(receivedAtMs: number, endsAtMs: number): boolean {
  return receivedAtMs <= endsAtMs + QUIZ_GRACE_MS;
}

/** Multi-correct quiz select: correct only when the chosen set equals the correct set exactly. */
export function isSelectCorrect(chosen: readonly string[], correct: readonly string[]): boolean {
  if (correct.length === 0) return false;
  const a = new Set(chosen);
  const b = new Set(correct);
  if (a.size !== b.size) return false;
  for (const id of a) if (!b.has(id)) return false;
  return true;
}

/** Standard competition ranking: 1, 2, 2, 4. Input need not be sorted. */
export function competitionRanks<T extends { points: number }>(rows: readonly T[]): (T & { rank: number })[] {
  const sorted = [...rows].sort((x, y) => y.points - x.points);
  return sorted.map((r) => ({ ...r, rank: 1 + sorted.filter((o) => o.points > r.points).length }));
}
