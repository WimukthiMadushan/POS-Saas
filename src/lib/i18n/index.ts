import en from "./en.json";
import si from "./si.json";

export type Locale = "en" | "si";
export const LOCALES: Locale[] = ["en", "si"];
export type Dictionary = typeof en;

const dictionaries: Record<Locale, Dictionary> = { en, si };

export function isLocale(v: unknown): v is Locale {
  return v === "en" || v === "si";
}

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale] ?? en;
}

type Join<K, P> = K extends string ? (P extends string ? `${K}.${P}` : never) : never;
type Paths<T> = T extends object ? { [K in keyof T]-?: T[K] extends object ? Join<K, Paths<T[K]>> : K }[keyof T] : never;
export type TranslationKey = Paths<Dictionary>;

/** Look up a dotted key, falling back to English, then to the key itself. */
export function translate(dict: Dictionary, key: TranslationKey, vars?: Record<string, string | number>): string {
  const lookup = (d: unknown) =>
    key.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Record<string, unknown>)[k] : undefined), d);
  let s = lookup(dict);
  if (typeof s !== "string") s = lookup(en);
  if (typeof s !== "string") return key;
  return vars ? (s as string).replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`)) : (s as string);
}

/** Flatten a dictionary to its dotted keys (used by the i18n parity test). */
export function flattenKeys(obj: object, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    v && typeof v === "object" ? flattenKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`],
  );
}
