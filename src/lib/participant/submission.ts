/**
 * Random id for one answer submission. A retry of the same submission reuses it, so the server stores the answer
 * once however many times the phone has to resend it (BACKEND-RULES.md §5, "Idempotent retries").
 */
export const newSubmissionId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `s${Date.now()}${Math.random().toString(36).slice(2)}`;
