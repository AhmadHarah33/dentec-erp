"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { LOCALES, LOCALE_COOKIE, LOCALE_LABEL, type Locale } from "@/lib/i18n";
import { useLocale } from "@/lib/i18n/context";
import { cn } from "@/lib/cn";

/** Arabic, Turkish or English: in the settings, and on the sign-in page. */
export function LocaleToggle() {
  const { locale, t } = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function switchTo(next: Locale) {
    if (next === locale) return;
    // One year; the locale is a display preference, not account state.
    document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    startTransition(() => router.refresh());
  }

  return (
    <div role="group" aria-label={t("page.settings.language")} className="flex gap-1">
      {LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          onClick={() => switchTo(l)}
          disabled={pending}
          aria-pressed={l === locale}
          className={cn(
            "flex-1 hit h-9 px-3 rounded-sm text-xs transition-colors",
            l === locale ? "bg-sunken text-ink font-semibold" : "text-muted hover:text-ink hover:bg-sunken",
          )}
        >
          {LOCALE_LABEL[l]}
        </button>
      ))}
    </div>
  );
}
