/** TanStack Query keys in one place so invalidation stays consistent. */
export const qk = {
  me: ["auth", "me"] as const,
  dashboard: ["dashboard"] as const,
  companies: (q?: object) => ["companies", q ?? {}] as const,
  company: (id: string) => ["company", id] as const,
  trainers: (q?: object) => ["trainers", q ?? {}] as const,
  trainer: (id: string) => ["trainer", id] as const,
  programs: (q?: object) => ["programs", q ?? {}] as const,
  program: (id: string) => ["program", id] as const,
  programParticipants: (id: string) => ["program", id, "participants"] as const,
  programSessions: (id: string) => ["program", id, "sessions"] as const,
  decks: (q?: object) => ["decks", q ?? {}] as const,
  deck: (id: string) => ["deck", id] as const,
  session: (id: string) => ["session", id] as const,
  team: ["team"] as const,
  report: (kind: "session" | "program" | "trainer" | "company", id: string, extra?: string) =>
    ["report", kind, id, extra ?? ""] as const,
  trainerView: (token: string) => ["trainer-view", token] as const,
  eventFeedback: (programId: string) => ["event-feedback", programId] as const,
  eventScreen: (eventId: number) => ["event-screen", eventId] as const,
  eventSync: ["event-sync"] as const,
  participantMe: (token: string) => ["participant", "me", token] as const,
};
