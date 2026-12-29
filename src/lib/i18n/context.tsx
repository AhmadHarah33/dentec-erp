"use client";

import { createContext, useContext, useMemo, type ReactNode } from "react";
import { DEFAULT_LOCALE, translatorFor, withNames, type Locale, type Names, type Translator } from ".";

interface LocaleValue {
  locale: Locale;
  t: Translator;
  dir: "rtl" | "ltr";
}

const LocaleContext = createContext<LocaleValue>({
  locale: DEFAULT_LOCALE,
  t: translatorFor(DEFAULT_LOCALE),
  dir: "rtl",
});

export function LocaleProvider({
  locale,
  names,
  children,
}: {
  locale: Locale;
  /** Words the company chose for itself, such as the names of the repair stages. */
  names?: Names;
  children: ReactNode;
}) {
  const value = useMemo<LocaleValue>(
    () => ({
      locale,
      t: withNames(translatorFor(locale), names),
      dir: locale === "ar" ? "rtl" : "ltr",
    }),
    [locale, names],
  );
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale(): LocaleValue {
  return useContext(LocaleContext);
}

/** Shorthand for the common case. */
export function useT(): Translator {
  return useContext(LocaleContext).t;
}
