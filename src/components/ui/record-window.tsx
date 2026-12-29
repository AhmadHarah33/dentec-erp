"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/context";
import { IconClose } from "./icons";
import { Grabber } from "./drawer";

/** Matches `window-out` in globals.css. */
const CLOSE_MS = 160;

const FOCUSABLE =
  "a[href], button:not(:disabled), input:not(:disabled), textarea:not(:disabled), [tabindex='0']";

/**
 * A record you work in, floating over the page it came from.
 *
 * It grows out of the thing that opened it and the page stays visible around
 * it. The header is quiet because the content carries its own title. On a
 * phone it is a sheet from the bottom, like every other panel in the app.
 *
 * `Drawer` is for looking a record up beside its list; this is for editing one.
 */
export function RecordWindow({
  open,
  onClose,
  title,
  footer,
  tools,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  footer?: ReactNode;
  /** Icon buttons in the header, before close. */
  tools?: ReactNode;
  children: ReactNode;
}) {
  const t = useT();
  const panel = useRef<HTMLDivElement>(null);
  // Still on screen while it fades out, showing what it last held.
  const [shown, setShown] = useState(open);
  const last = useRef({ title, footer, tools, children });
  if (open && !shown) setShown(true);

  useEffect(() => {
    if (open) last.current = { title, footer, tools, children };
  });

  useEffect(() => {
    if (open || !shown) return;
    const timer = setTimeout(() => setShown(false), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [open, shown]);

  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const field = el.contains(opener);
    if (opener && opener !== document.body && !field) {
      const from = opener.getBoundingClientRect();
      // Layout offsets, because the opening animation has already scaled it.
      const x = from.left + from.width / 2 - el.offsetLeft;
      const y = from.top + from.height / 2 - el.offsetTop;
      el.style.transformOrigin = `${x}px ${y}px`;
    }
    if (!field) el.focus({ preventScroll: true });
    return () => {
      if (!field && opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      // A menu, a text field or a dialog on top takes the key first.
      if (e.defaultPrevented || document.querySelector("[data-modal]")) return;
      // One window can open over another; only the top one answers.
      const windows = document.querySelectorAll("[data-window]:not([inert])");
      if (!windows[windows.length - 1]?.contains(panel.current)) return;
      if (e.key === "Escape") onClose();
      if (e.key !== "Tab" || !panel.current?.contains(document.activeElement)) return;
      // Tab goes round inside the window, never to the page behind it.
      const stops = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((s) => s.offsetParent);
      const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
      if (document.activeElement !== edge && !(e.shiftKey && document.activeElement === panel.current)) return;
      e.preventDefault();
      (e.shiftKey ? stops[stops.length - 1] : stops[0])?.focus();
    }
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!shown) return null;
  const view = open ? { title, footer, tools, children } : last.current;

  return (
    <div className="fixed inset-0 z-50 no-print" data-window inert={!open}>
      <div
        className={cn("absolute inset-0 bg-ink/35 sm:bg-ink/8", open ? "anim-fade" : "anim-fade-out")}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={view.title}
        tabIndex={-1}
        className={cn(
          "absolute bg-surface flex flex-col outline-none shadow-window",
          "inset-x-0 bottom-0 h-[92dvh] rounded-t-sheet",
          // Pinned near the top rather than centred, so it does not shift up
          // and down as parts and notes make it taller.
          "sm:bottom-auto sm:top-[7dvh] sm:mx-auto sm:w-[min(50rem,calc(100vw-4rem))]",
          "sm:h-auto sm:max-h-[86dvh] sm:rounded-sheet",
          open ? "anim-sheet sm:anim-window" : "anim-sheet-out sm:anim-window-out",
        )}
      >
        <Grabber />
        <div className="flex items-center gap-1 px-4 sm:ps-8 sm:pe-5 min-h-12 pt-1 sm:pt-2 shrink-0">
          <h2 className="flex-1 min-w-0 truncate text-2xs text-muted"><bdi>{view.title}</bdi></h2>
          {view.tools}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("action.close")}
            className="shrink-0 grid place-items-center size-11 md:size-9 -me-2 sm:me-0 rounded-sm text-muted hover:text-ink hover:bg-sunken transition-colors"
          >
            <IconClose size={20} />
          </button>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-8 pt-2 pb-10 sm:pb-8">
          {view.children}
        </div>
        {view.footer && (
          <div className="flex items-center gap-2 px-4 sm:px-8 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-4 hairline-t shrink-0 max-sm:[&>*]:flex-1">
            {view.footer}
          </div>
        )}
      </div>
    </div>
  );
}
