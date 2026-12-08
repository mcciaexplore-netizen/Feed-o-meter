/**
 * The Development Team's spec (section 8A) says "Always use HTTPS": every call carries the participant's secret token.
 * An address is accepted when it is https. Plain http is accepted only for this very PC, which is how a test copy of
 * their API is reached. No imports, so the setup script can use it too.
 */
export function isSecureBase(base: string): boolean {
  try {
    const u = new URL(base);
    if (u.protocol === "https:") return true;
    return u.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
  } catch {
    return false;
  }
}
