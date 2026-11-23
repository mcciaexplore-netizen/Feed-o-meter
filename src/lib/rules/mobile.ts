/**
 * Mobile number cleaning. Same rule in the mock and the real backend (BACKEND-RULES.md §Mobile numbers).
 *
 * 1. Remove everything that is not a digit (spaces, dashes, brackets, dots, leading +).
 * 2. If 12 digits starting with 91 → drop the 91.
 * 3. If 11 digits starting with 0 → drop the 0.
 * 4. Result must be exactly 10 digits starting with 6, 7, 8 or 9. Otherwise invalid (null).
 */
export function cleanMobile(input: string | null | undefined): string | null {
  if (!input) return null;
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 13 && digits.startsWith("091")) digits = digits.slice(3);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

/** For admin screens: 98765 43210 */
export function formatMobile(clean: string): string {
  return clean.length === 10 ? `${clean.slice(0, 5)} ${clean.slice(5)}` : clean;
}
