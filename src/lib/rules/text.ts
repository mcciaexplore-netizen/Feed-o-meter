/** Text normalisation shared by word clouds, type-answer matching and names. */

/** Lowercase, trim, collapse inner spaces. Used to group words and match type answers. */
export function normaliseText(s: string): string {
  return s.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
}

/** Quiz type answer: matched ignoring case and extra spaces. */
export function matchesAcceptedAnswer(answer: string, accepted: readonly string[]): boolean {
  const a = normaliseText(answer);
  return a.length > 0 && accepted.some((x) => normaliseText(x) === a);
}

export function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? "";
}

/** Leaderboard name: first name + last name initial. "Rahul Sharma" → "Rahul S." */
export function leaderboardName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Participant";
  if (parts.length === 1) return parts[0]!;
  const last = parts[parts.length - 1]!;
  return `${parts[0]} ${last.charAt(0).toUpperCase()}.`;
}

/** Split a word cloud entry into at most `maxWords` words. Returns null if it has more. */
export function wordCloudEntry(raw: string, maxWords: number): string | null {
  const cleaned = raw.trim().replace(/\s+/g, " ");
  if (!cleaned) return null;
  return cleaned.split(" ").length <= maxWords ? cleaned : null;
}

// Small English list for the profanity filter (word cloud). Hindi and Marathi lists can be added.
const PROFANITY = new Set([
  "fuck",
  "fucking",
  "shit",
  "bitch",
  "bastard",
  "asshole",
  "dick",
  "cunt",
  "bullshit",
  "crap",
  "damn",
  "slut",
  "whore",
]);

export function containsProfanity(s: string): boolean {
  return normaliseText(s)
    .split(/[^a-z]+/)
    .some((w) => PROFANITY.has(w));
}

/** Name for comparison: normalised, dots/commas/hyphens removed. "Rahul S. Sharma" → "rahul s sharma" */
function nameKey(s: string): string {
  return normaliseText(s.replace(/[.,'’\-_]/g, " "));
}

/**
 * How well a typed name matches a registered name (used when one mobile number belongs to several people).
 *  - "exact": same full name, ignoring case, spaces and punctuation
 *  - "first": same first name
 *  - "none"
 */
export function nameMatch(typed: string, registered: string): "exact" | "first" | "none" {
  const a = nameKey(typed);
  const b = nameKey(registered);
  if (!a || !b) return "none";
  if (a === b) return "exact";
  return a.split(" ")[0] === b.split(" ")[0] ? "first" : "none";
}

/**
 * Pick the one person a typed name points to among people sharing a mobile number.
 * An exact full-name match wins; otherwise a first-name match, but only if exactly one person has it.
 * Returns null when it is still unclear.
 */
export function pickByName<T>(typed: string, people: readonly T[], nameOf: (p: T) => string): T | null {
  const exact = people.filter((p) => nameMatch(typed, nameOf(p)) === "exact");
  if (exact.length === 1) return exact[0]!;
  if (exact.length > 1) return null;
  const first = people.filter((p) => nameMatch(typed, nameOf(p)) === "first");
  return first.length === 1 ? first[0]! : null;
}
