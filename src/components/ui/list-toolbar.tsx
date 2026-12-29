"use client";

import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/context";
import { IconFilter, IconSearch } from "./icons";

/**
 * The part of a page's opening sentence that needs you: a dotted underline and
 * a tone. Pressing it filters the list below to exactly those rows.
 */
export function LeadAction({
  tone = "danger",
  pressed,
  onClick,
  children,
}: {
  tone?: "danger" | "warn";
  pressed?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={pressed}
      className={cn(
        "font-semibold underline decoration-dotted decoration-2 underline-offset-4 py-2 -my-2 text-start",
        tone === "danger" ? "text-danger" : "text-warn",
      )}
    >
      {children}
    </button>
  );
}

/** An icon-only control: 44px to press on a phone, 40px with a mouse. */
export function IconButton({
  label,
  active,
  marked,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  /** A small dot: something behind this button is switched on. */
  marked?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={active}
      className={cn(
        "relative grid place-items-center size-11 md:size-10 rounded-btn shrink-0 transition-colors",
        active ? "bg-sunken text-ink" : "text-muted hover:text-ink hover:bg-sunken",
      )}
    >
      {children}
      {marked && (
        <span aria-hidden="true" className="absolute top-2 end-2 size-2 rounded-full bg-accent" />
      )}
    </button>
  );
}

/**
 * The one line above every list: search, filters behind an icon, and the
 * page's main action at the end. Filters stay folded because most visits do
 * not need them; the dot on the icon says when one is on.
 */
export function ListToolbar({
  query,
  onQuery,
  filters,
  filtersActive,
  extra,
  action,
}: {
  /** Omit both to leave the search box out. */
  query?: string;
  onQuery?: (next: string) => void;
  filters?: ReactNode;
  filtersActive?: boolean;
  /** Icon buttons beside the filter, such as a board/list switch. */
  extra?: ReactNode;
  action?: ReactNode;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);

  return (
    <div className="mb-3 no-print">
      <div className="flex flex-wrap items-center gap-1.5">
        {onQuery && (
          <div className="relative flex-1 min-w-32 md:max-w-80">
            <IconSearch
              size={18}
              className="absolute start-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder={t("action.search")}
              aria-label={t("action.search")}
              className="h-11 md:h-10 rounded-btn bg-sunken ps-10 pe-3 text-sm md:text-xs placeholder:text-muted"
            />
          </div>
        )}
        {filters && (
          <IconButton
            label={t("action.filter")}
            active={open}
            marked={filtersActive}
            onClick={() => setOpen((v) => !v)}
          >
            <IconFilter size={20} />
          </IconButton>
        )}
        {extra}
        {action && <div className="ms-auto shrink-0">{action}</div>}
      </div>
      {filters && open && (
        <div className="anim-rise mt-2 p-3 rounded-lg bg-sunken grid grid-cols-2 gap-2 items-center max-md:[&>*]:w-full md:flex md:flex-wrap">
          {filters}
        </div>
      )}
    </div>
  );
}
