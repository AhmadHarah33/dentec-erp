"use client";

import { useEffect, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/context";
import { Button } from "./primitives";
import { IconClose } from "./icons";
import { Grabber } from "./drawer";
import { useClosing } from "./use-closing";

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  width = "md",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  width?: "sm" | "md" | "lg" | "xl";
}) {
  const t = useT();
  const { shown, view } = useClosing(open, { title, description, children, footer });

  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    // Stop the page behind the dialog from scrolling with it.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!shown) return null;

  const widths = {
    sm: "max-w-sm",
    md: "max-w-lg",
    lg: "max-w-2xl",
    xl: "max-w-4xl",
  } as const;

  return (
    <div data-modal={open || undefined} inert={!open} className="fixed inset-0 z-50 flex items-end sm:items-start justify-center sm:overflow-y-auto sm:p-8 no-print">
      <div
        className={cn("fixed inset-0 bg-ink/35", open ? "anim-fade" : "anim-fade-out")}
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={view.title}
        className={cn(
          "relative w-full bg-surface shadow-modal flex flex-col",
          // Phone: a sheet from the bottom that scrolls inside itself, so its
          // buttons never leave the screen. Wider: a centred dialog.
          open ? "anim-sheet sm:anim-rise" : "anim-sheet-out sm:anim-fade-out",
          "max-h-[92dvh] rounded-t-sheet",
          "sm:max-h-none sm:rounded-lg sm:border sm:border-line sm:my-auto",
          widths[width],
        )}
      >
        <Grabber />
        <div className="flex items-center justify-between gap-4 px-4 sm:px-5 min-h-[60px] py-2 hairline-b shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold truncate">{view.title}</h2>
            {view.description && (
              <p className="text-2xs text-muted mt-0.5 truncate">{view.description}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("action.close")}
            className="shrink-0 grid place-items-center size-11 -me-2 rounded-sm text-muted hover:text-ink hover:bg-sunken transition-colors"
          >
            <IconClose size={22} />
          </button>
        </div>

        <div className="p-4 sm:p-5 max-sm:overflow-y-auto overscroll-contain">{view.children}</div>

        {view.footer && (
          <div className="flex items-center sm:justify-end gap-2 px-4 sm:px-5 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] hairline-t shrink-0 max-sm:[&>*]:flex-1">
            {view.footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function Confirm({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  tone = "danger",
  pending,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message?: string;
  confirmLabel?: string;
  tone?: "danger" | "primary";
  pending?: boolean;
}) {
  const t = useT();
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      width="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            {t("action.cancel")}
          </Button>
          <Button
            variant={tone === "danger" ? "danger" : "primary"}
            onClick={onConfirm}
            disabled={pending}
          >
            {confirmLabel ?? t("action.confirm")}
          </Button>
        </>
      }
    >
      <p className="text-xs text-muted leading-relaxed">{message}</p>
    </Modal>
  );
}
