/**
 * Participant identity. The token comes from the WhatsApp link (/p/{token}) or from POST /join.
 * It is kept in localStorage and sent in the X-Participant-Token header, never in a query string.
 */
const KEY = "pulse.participant.token";

export function getParticipantToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null; // storage blocked (some in-app browsers): the URL token still works
  }
}

export function setParticipantToken(token: string) {
  try {
    window.localStorage.setItem(KEY, token);
  } catch {
    /* ignore */
  }
}

export function clearParticipantToken() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
