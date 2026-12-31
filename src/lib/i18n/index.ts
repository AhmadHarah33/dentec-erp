import ar, { type MessageKey } from "./ar";
import en from "./en";
import tr from "./tr";

export type Locale = "ar" | "tr" | "en";
export type { MessageKey };

export const LOCALES: Locale[] = ["ar", "tr", "en"];
export const DEFAULT_LOCALE: Locale = "ar";
export const LOCALE_COOKIE = "dentec_locale";

const DICTIONARY: Record<Locale, Record<MessageKey, string>> = { ar, tr, en };

export const LOCALE_LABEL: Record<Locale, string> = {
  ar: "العربية",
  tr: "Türkçe",
  en: "English",
};

export function dirFor(locale: Locale): "rtl" | "ltr" {
  return locale === "ar" ? "rtl" : "ltr";
}

export function isLocale(v: unknown): v is Locale {
  return LOCALES.includes(v as Locale);
}

/**
 * Look up a message. `tr.ts` and `en.ts` are complete mirrors of `ar.ts`,
 * enforced at compile time by their `Record<MessageKey, string>` type. The
 * `ar[key] ?? key` fallback stays only as a defensive guard; it should never
 * actually trigger.
 *
 * `{name}` placeholders are replaced from `vars`.
 */
export function translate(
  locale: Locale,
  key: MessageKey,
  vars?: Record<string, string | number>,
): string {
  const message = DICTIONARY[locale]?.[key] ?? ar[key] ?? key;
  if (!vars) return message;
  return message.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

export type Translator = (
  key: MessageKey,
  vars?: Record<string, string | number>,
) => string;

/** Bind a translator to one locale. */
export function translatorFor(locale: Locale): Translator {
  return (key, vars) => translate(locale, key, vars);
}

/** Company wording that replaces a dictionary entry in every language. */
export type Names = Partial<Record<MessageKey, string>>;

export function withNames(t: Translator, names?: Names): Translator {
  return names ? (key, vars) => names[key] ?? t(key, vars) : t;
}
