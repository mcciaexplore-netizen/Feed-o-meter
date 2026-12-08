/**
 * Admin passwords. A saved password is never the password itself:
 *   scrypt$<N>$<r>$<p>$<salt, base64>$<hash, base64>
 * (scrypt is the slow hash built into Node, so no extra package is needed). The same text always checks the same
 * way, a wrong guess takes the same time as a right one, and two people with the same password get different hashes.
 *
 * The local test data (seed.ts) uses "plain:<password>" so the unit tests stay fast. That form is accepted only
 * when the app is not in production mode (see isProduction in ./mode.ts).
 */
import crypto from "node:crypto";
import { isProduction } from "./mode";

const N = 16384;
const R = 8;
const P = 1;
const KEY_LEN = 64;

/** Turn a password into the text that is saved. */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, KEY_LEN, { N, r: R, p: P });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

/** Does this password match the saved text? */
export function verifyPassword(saved: string | null, password: string): boolean {
  if (!saved) return false;
  if (saved.startsWith("plain:")) {
    if (isProduction()) return false; // test-data passwords never work on a real installation
    return safeEqual(Buffer.from(saved.slice(6)), Buffer.from(password));
  }
  const parts = saved.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, salt, hash] = parts as [string, string, string, string, string, string];
  try {
    const expected = Buffer.from(hash, "base64");
    const actual = crypto.scryptSync(password, Buffer.from(salt, "base64"), expected.length, {
      N: Number(n),
      r: Number(r),
      p: Number(p),
    });
    return safeEqual(actual, expected);
  } catch {
    return false;
  }
}

/** Constant-time equality for two byte strings (different lengths are simply "not equal"). */
export function safeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) {
    // still do a comparison so the time does not reveal the length
    crypto.timingSafeEqual(a, a);
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}
