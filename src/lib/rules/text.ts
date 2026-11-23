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
