"use client";

/**
 * After "Notification menu" by Origin UI, on Dentec's tokens.
 *
 * MIT License, Copyright (c) 2025 coss.com and Origin UI
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import * as Popover from "@radix-ui/react-popover";
import { markBellSeen, readBell } from "@/app/actions/bell";
import type { BellEvent } from "@/lib/bell";
import { cn } from "@/lib/cn";
import { addDays, formatDate } from "@/lib/dates";
import { useLocale } from "@/lib/i18n/context";
import { Num } from "@/components/ui/primitives";
import { IconBell } from "@/components/ui/icons";
import { RailLabel } from "./rail";

/** Often enough for an office; coming back to the page asks again at once. */
const EVERY = 2 * 60_000;

interface Bell {
  events: BellEvent[] | null;
  seenAt: string;
  refresh: () => void;
  markSeen: () => void;
}

const Context = createContext<Bell | null>(null);

/** One bell for the page, wherever its button stands. */
export function BellProvider({ children }: { children: ReactNode }) {
  const [events, setEvents] = useState<BellEvent[] | null>(null);
  const [seenAt, setSeenAt] = useState("");

  const refresh = useCallback(() => {
    // A failed check is tried again in two minutes; it is not worth an error.
    readBell()
      .then((r) => {
        if (!r.ok) return;
        setEvents(r.data.events);
        setSeenAt((was) => (r.data.seenAt > was ? r.data.seenAt : was));
      })
      .catch(() => {});
  }, []);

  const markSeen = useCallback(() => {
    setSeenAt(new Date().toISOString());
    markBellSeen().catch(() => {});
  }, []);

  useEffect(() => {
    const look = () => document.visibilityState === "visible" && refresh();
    look();
    const timer = setInterval(look, EVERY);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [refresh]);

  const value = useMemo(() => ({ events, seenAt, refresh, markSeen }), [events, seenAt, refresh, markSeen]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

const zone = "Asia/Damascus";
const dayOf = (at: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(at);
const timeOf = (at: Date) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(at);

export function BellMenu({ variant }: { variant: "sidebar" | "phone" }) {
  const { t, locale } = useLocale();
  const bell = useContext(Context);
  const [open, setOpen] = useState(false);
  /** What counted as seen when it was opened, so the marks stay while it is read. */
  const [before, setBefore] = useState("");
  if (!bell) return null;

  const { events, seenAt } = bell;
  const fresh = events?.filter((e) => e.at > seenAt).length ?? 0;
  const name = fresh > 0 ? t("bell.withNew", { n: fresh }) : t("bell.title");
  const today = dayOf(new Date());

  function toggle(next: boolean) {
    setOpen(next);
    if (!next || !bell) return;
    setBefore(seenAt);
    if (fresh > 0) bell.markSeen();
  }

  const when = (at: string) => {
    const d = new Date(at);
    const day = dayOf(d);
    const label = day === today ? t("service.today") : day === addDays(today, -1) ? t("mgr.yesterday") : formatDate(day, locale);
    return (
      <>
        {label} <Num>{timeOf(d)}</Num>
      </>
    );
  };

  return (
    <Popover.Root open={open} onOpenChange={toggle}>
      <Popover.Trigger
        aria-label={name}
        data-tip={variant === "sidebar" ? t("bell.title") : undefined}
        className={
          variant === "sidebar"
            ? "flex items-center gap-3 w-full h-10 px-3 rounded-btn text-xs font-medium text-muted hover:text-ink hover:bg-cream/60 transition-colors"
            : "grid place-items-center size-11 rounded-btn text-muted hover:text-ink hover:bg-sunken transition-colors"
        }
      >
        <span className="relative shrink-0">
          <IconBell size={variant === "sidebar" ? 20 : 22} />
          {fresh > 0 && (
            <span aria-hidden className="absolute -top-0.5 -end-0.5 size-2 rounded-full bg-danger ring-2 ring-surface" />
          )}
        </span>
        {variant === "sidebar" && (
          <RailLabel className="flex-1 flex items-center justify-between">
            {t("bell.title")}
            {fresh > 0 && <Num className="text-2xs font-semibold text-danger">{fresh}</Num>}
          </RailLabel>
        )}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          side={variant === "sidebar" ? (locale === "ar" ? "left" : "right") : "bottom"}
          align="start"
          sideOffset={8}
          collisionPadding={12}
          aria-label={t("bell.title")}
          className="anim-pop z-[60] w-96 max-w-[calc(100vw-1.5rem)] rounded-lg border border-line bg-surface shadow-pop outline-none"
        >
          <h2 className="px-4 h-12 flex items-center text-sm font-semibold hairline-b">{t("bell.title")}</h2>
          {!events ? (
            <p className="px-4 py-8 text-center text-2xs text-muted">{t("audit.loading")}</p>
          ) : events.length === 0 ? (
            <p className="px-4 py-8 text-center text-2xs text-muted">{t("bell.empty")}</p>
          ) : (
            <ul className="p-1 max-h-[min(30rem,calc(var(--radix-popover-content-available-height)-3rem))] overflow-y-auto overscroll-contain">
              {events.map((e) => {
                const unread = e.at > before;
                return (
                  <li key={e.id}>
                    <Link
                      href={e.href}
                      onClick={() => setOpen(false)}
                      className="flex items-start gap-3 px-3 py-2.5 rounded-sm hover:bg-sunken transition-colors"
                    >
                      <span className="flex-1 min-w-0">
                        <span className={cn("block text-xs", unread && "font-semibold")}>{e.text}</span>
                        <span className="block text-2xs text-muted mt-0.5">{when(e.at)}</span>
                      </span>
                      {unread && (
                        <span className="mt-2 shrink-0">
                          <span aria-hidden className="block size-2 rounded-full bg-danger" />
                          <span className="sr-only">{t("bell.unread")}</span>
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
