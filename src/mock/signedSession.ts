/**
 * Sign-in tokens that ANY server copy can check by itself, for the testing-only mode with no database
 * (MCCIA_STORAGE=memory on Vercel).
 *
 * Why: in that mode every server copy has its own memory, so a sign-in made on one copy is unknown to the others, and a
 * page that asks for several things at once got "not signed in" from the copies that had not seen the sign-in.
 * A signed token carries who it is for and when it ends, and is checked with a secret that every copy shares
 * (MCCIA_SESSION_SECRET, at least 32 characters). Nothing needs to be looked up.
 *
 * Only used when BOTH hold: the data is in the testing-only memory copy, and MCCIA_SESSION_SECRET is set. With a real
 * database (or a real installation) the normal stored tokens are used, which can also be revoked at once.
 * Limits (testing mode only): signing out clears the token in the browser but cannot cancel it on other copies until it
 * ends (12 hours); and the person must exist on the copy that checks it (the first admin always does).
 */
import crypto from "node:crypto";
import { safeEqual } from "./password";
import { testingMemoryInUse } from "./remoteStore";

const PREFIX = "s1";
export const SIGNED_SESSION_HOURS = 12;

const secret = () => (process.env.MCCIA_SESSION_SECRET ?? "").trim();

export function signedSessionsOn(): boolean {
  return secret().length >= 32 && testingMemoryInUse();
}

const mac = (body: string) => crypto.createHmac("sha256", secret()).update(`${PREFIX}.${body}`).digest("base64url");

/** A token for this email that ends at `expiresAtMs`. */
export function signSession(email: string, expiresAtMs: number): string {
  const body = Buffer.from(JSON.stringify({ e: email.toLowerCase(), x: expiresAtMs })).toString("base64url");
  return `${PREFIX}.${body}.${mac(body)}`;
}

/** The email a token was made for, or null when it is not one of ours, was changed, or has ended. */
export function readSession(token: string, now = Date.now()): string | null {
  if (!secret()) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX) return null;
  const [, body, sig] = parts;
  if (!safeEqual(Buffer.from(sig), Buffer.from(mac(body)))) return null;
  try {
    const { e, x } = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { e?: unknown; x?: unknown };
    if (typeof e !== "string" || typeof x !== "number" || x < now) return null;
    return e;
  } catch {
    return null;
  }
}
