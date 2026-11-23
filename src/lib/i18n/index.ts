import { en, type StringKey, type Strings } from "./strings.en";

const catalogs: Record<string, Strings> = { en };
let current: Strings = en;

export function setLocale(locale: string) {
  current = catalogs[locale] ?? en;
}

/** t("home.greeting", { name: "Rahul" }) → "Hi Rahul" */
export function t(key: StringKey, vars?: Record<string, string | number>): string {
  let s: string = current[key] ?? en[key];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

export type { StringKey };
