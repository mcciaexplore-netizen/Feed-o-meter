/**
 * Admin auth token storage. All admin login code lives in src/lib/auth so it can later switch to
 * MCCIA App Hub single sign-on (same Zoho email) without touching screens.
 */
const KEY = "pulse.admin.session";
export const ADMIN_UNAUTHORIZED_EVENT = "pulse:admin-unauthorized";
const CHANGE_EVENT = "pulse:admin-session";

export interface StoredAdminSession {
  token: string;
  expires_at: string;
}

export function getAdminSession(): StoredAdminSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as StoredAdminSession;
    if (!s.token || new Date(s.expires_at).getTime() < Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}

export const getAdminToken = () => getAdminSession()?.token ?? null;

export function setAdminSession(s: StoredAdminSession | null) {
  if (typeof window === "undefined") return;
  if (s) window.localStorage.setItem(KEY, JSON.stringify(s));
  else window.localStorage.removeItem(KEY);
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** For useSyncExternalStore: re-render when the session changes (this tab or another tab). */
export function subscribeAdminSession(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function notifyAdminUnauthorized() {
  if (typeof window === "undefined") return;
  setAdminSession(null);
  window.dispatchEvent(new Event(ADMIN_UNAUTHORIZED_EVENT));
}
