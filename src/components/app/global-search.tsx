"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/context";
import { searchIndex, type SearchEntry, type SearchKind } from "@/lib/search";
import {
  IconClose,
  IconDocument,
  IconSearch,
  IconQuote,
  IconTooth,
  IconTruck,
  IconUsers,
  IconWrench,
} from "@/components/ui/icons";
import type { MessageKey } from "@/lib/i18n";

const KIND_ICON = {
  invoice: IconDocument,
  quote: IconQuote,
  customer: IconUsers,
  supplier: IconTruck,
  item: IconTooth,
  job: IconWrench,
} as const;

const KIND_LABEL: Record<SearchKind, MessageKey> = {
  invoice: "shell.group.invoices",
  quote: "shell.group.quotes",
  customer: "shell.group.customers",
  supplier: "shell.group.suppliers",
  item: "shell.group.items",
  job: "shell.group.jobs",
};

const OPEN_EVENT = "dentec:open-search";

/** Opens the search from anywhere: the sidebar, the phone's top bar. */
export function openSearch() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

/**
 * One box that finds an invoice number, a customer, a part or a job from any
 * page. Mounted once in the shell. Keyboard-first: Ctrl K opens, arrows move,
 * Enter goes, Escape closes. It appears without animation because it is
 * opened many times a day.
 */
export function GlobalSearch({ entries }: { entries: SearchEntry[] }) {
  const t = useT();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);

  const results = useMemo(() => searchIndex(entries, query), [entries, query]);

  useEffect(() => setCursor(0), [query]);

  useEffect(() => {
    function show() {
      returnTo.current = document.activeElement as HTMLElement | null;
      setQuery("");
      setOpen(true);
    }
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        show();
      }
    }
    window.addEventListener(OPEN_EVENT, show);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener(OPEN_EVENT, show);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  function close() {
    setOpen(false);
    returnTo.current?.focus();
  }

  function go(entry: SearchEntry) {
    setOpen(false);
    router.push(entry.href);
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") return close();
    if (!results.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => (c + 1) % results.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => (c - 1 + results.length) % results.length);
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(results[cursor]);
    }
  }

  if (!open) return null;
  const typed = query.trim().length > 0;

  return (
    <div className="fixed inset-0 z-50 no-print sm:p-6 sm:pt-[12vh]" onKeyDown={onKey}>
      <div className="absolute inset-0 bg-ink/35" onClick={close} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("action.search")}
        className="relative mx-auto w-full sm:max-w-xl max-sm:h-full bg-surface sm:rounded-lg shadow-modal flex flex-col sm:max-h-[70vh] pt-[env(safe-area-inset-top)]"
      >
        <div className="flex items-center gap-3 h-14 ps-4 pe-2 hairline-b shrink-0">
          <IconSearch size={20} className="text-muted shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("shell.searchPlaceholder")}
            aria-label={t("action.search")}
            role="combobox"
            aria-expanded={typed}
            aria-controls="global-search-results"
            className="flex-1 min-w-0 h-full bg-transparent text-sm placeholder:text-faint focus-visible:outline-none"
          />
          <button
            type="button"
            onClick={close}
            aria-label={t("action.close")}
            className="grid place-items-center size-11 rounded-sm text-muted hover:text-ink hover:bg-sunken shrink-0"
          >
            <IconClose size={22} />
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain">
          {results.length === 0 ? (
            <p className="px-4 py-4 text-2xs text-muted">
              {query.trim().length < 2 ? t("shell.searchHint") : t("shell.noResults")}
            </p>
          ) : (
            <ul id="global-search-results" role="listbox" className="p-2">
              {results.map((r, i) => {
                const Glyph = KIND_ICON[r.kind];
                return (
                  <li key={r.kind + r.href + r.label}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={i === cursor}
                      onMouseEnter={() => setCursor(i)}
                      onClick={() => go(r)}
                      className={cn(
                        "w-full flex items-center gap-3 px-2.5 min-h-14 py-1.5 rounded-sm text-start",
                        i === cursor && "bg-sunken",
                      )}
                    >
                      <Glyph size={20} className="text-muted shrink-0" />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-medium truncate">{r.label}</span>
                        {r.sub && (
                          <span className="block text-2xs text-muted truncate">{r.sub}</span>
                        )}
                      </span>
                      <span className="text-2xs text-faint shrink-0">{t(KIND_LABEL[r.kind])}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
