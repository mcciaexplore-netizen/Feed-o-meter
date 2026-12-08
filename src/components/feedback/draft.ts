/**
 * The half-filled feedback form, kept on this phone only (never sent anywhere, and never holding the token).
 * It is removed as soon as the feedback is saved. Storage can be blocked (private mode), so everything is wrapped.
 */
import type { AnswerValue } from "@/components/participant/session/answers";

export interface Draft {
  /** The form version the draft belongs to. A republished form drops old drafts. */
  published_at: string;
  index: number;
  drafts: Record<string, AnswerValue>;
}

interface Key {
  eventId: number;
  participantId: number;
}
const storageKey = (k: Key) => `pulse:eventfb:${k.eventId}:${k.participantId}`;

export function loadDraft(k: Key, publishedAt: string): Draft | null {
  try {
    const raw = window.localStorage.getItem(storageKey(k));
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    if (d.published_at !== publishedAt || typeof d.index !== "number" || typeof d.drafts !== "object") return null;
    return d;
  } catch {
    return null;
  }
}

export function saveDraft(k: Key, d: Draft) {
  try {
    window.localStorage.setItem(storageKey(k), JSON.stringify(d));
  } catch {
    /* storage blocked: the form still works, it just cannot be restored */
  }
}

export function clearDraft(k: Key) {
  try {
    window.localStorage.removeItem(storageKey(k));
  } catch {
    /* storage blocked */
  }
}
