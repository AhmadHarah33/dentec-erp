"use client";

import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/context";
import { IconClose } from "./icons";

/**
 * A record opened over its list.
 *
 * Clicking a row must not cost you your filters, your scroll position or your
 * place in a scan — so a row opens here, read-only, and editing is the one
 * thing that takes you to a full page. That is the rule everywhere in the app:
 * drawer to look, page to edit.
 *
 * On a wide desktop it docks: the list moves over, stays lit and stays
 * clickable, so you can step through records without closing anything.
 *
 * On a phone it is a bottom sheet instead of a side panel, because a 320px
 * side panel on a 375px screen is a full-screen dialog wearing a costume.
 */
export function Drawer({
  open,
  onClose,
  title,
  meta,
  badge,
  footer,
  tools,
  record = false,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  meta?: string;
  /** Status chip beside the title. */
  badge?: ReactNode;
  /** Actions pinned to the foot — normally the link to the full page. */
  footer?: ReactNode;
  /** Icon buttons in the header, before close. */
  tools?: ReactNode;
  /**
   * A whole record you work in, not a summary: a wider panel with a quiet
   * header, because the content carries its own title.
   */
  record?: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const [docked, setDocked] = useState(false);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 80rem)");
    const update = () => setDocked(wide.matches);
    update();
    wide.addEventListener("change", update);
    return () => wide.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    if (!open || !docked) return;
    const root = document.documentElement;
    root.dataset.docked = "";
    if (record) root.style.setProperty("--panel-width", "clamp(29rem, 42vw, 46rem)");
    return () => {
      delete root.dataset.docked;
      root.style.removeProperty("--panel-width");
    };
  }, [open, docked, record]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      // A menu, a text field or a dialog on top takes Escape first.
      if (e.key !== "Escape" || e.defaultPrevented || document.querySelector("[data-modal]")) return;
      onClose();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    if (!docked) document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose, docked]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 no-print xl:pointer-events-none">
      <div
        className="anim-fade absolute inset-0 bg-ink/35 xl:hidden"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal={!docked}
        aria-label={title}
        className={cn(
          "absolute bg-surface shadow-modal flex flex-col",
          // It rises from the bottom on a phone and slides in from the inline
          // end above it, matching the edge it is pinned to in each case.
          "anim-sheet sm:anim-slide-end",
          // Phone: a sheet rising from the bottom, capped so the list behind
          // it stays visible and the dialog still reads as temporary.
          "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-sheet",
          // Tablet and up: a panel down the inline end, full height.
          "sm:inset-y-0 sm:start-auto sm:end-0 sm:max-h-none",
          record ? "max-sm:h-[92dvh] max-sm:max-h-none sm:w-[34rem]" : "sm:w-[26rem]",
          "sm:rounded-none sm:border-s sm:border-line",
          "xl:pointer-events-auto xl:w-(--panel-width) xl:shadow-none",
        )}
      >
        <Grabber />
        <div
          className={cn(
            "flex items-center gap-1 px-4 sm:px-5 shrink-0",
            record ? "min-h-12 pt-1" : "min-h-[60px] py-2 hairline-b",
          )}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className={cn("truncate", record ? "text-2xs text-muted num" : "text-sm font-semibold")}>
                {title}
              </h2>
              {badge}
            </div>
            {meta && <p className="text-2xs text-muted mt-0.5 truncate">{meta}</p>}
          </div>
          {tools}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("action.close")}
            className="shrink-0 grid place-items-center size-11 -me-2 rounded-sm text-muted hover:text-ink hover:bg-sunken transition-colors"
          >
            <IconClose size={22} />
          </button>
        </div>

        <div className={cn("flex-1 overflow-y-auto overscroll-contain py-2", record ? "px-4 sm:px-8 pb-10" : "px-4 sm:px-5")}>
          {children}
        </div>

        {footer && (
          <div className="flex items-center justify-between gap-2 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] hairline-t shrink-0 max-sm:[&>*]:flex-1">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

/** The short bar at the top of a phone sheet that says it came from below. */
export function Grabber() {
  return (
    <span
      aria-hidden="true"
      className="sm:hidden shrink-0 self-center mt-2 h-1 w-9 rounded-full bg-line-strong"
    />
  );
}

/** A block of labelled values inside a drawer, hairline-separated. */
export function DrawerSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="py-2">
      {title && (
        <h3 className="text-xs font-semibold text-muted mb-1 pt-2">
          {title}
        </h3>
      )}
      <div className="divide-y divide-line">{children}</div>
    </section>
  );
}
