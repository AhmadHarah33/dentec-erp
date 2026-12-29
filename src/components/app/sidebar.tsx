"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { isActive, navFor, RAIL_COOKIE } from "@/lib/nav";
import { useT } from "@/lib/i18n/context";
import { IconSearch, IconSidebar } from "@/components/ui/icons";
import { openSearch } from "./global-search";
import { QuickCreate } from "./quick-create";
import { UserMenu } from "./user-menu";
import { useMember } from "./member-context";
import { BellMenu } from "./bell";
import { RailLabel, ROW } from "./rail";

/** Every destination this role has. Used by the sidebar and the phone menu. */
export function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const t = useT();
  const pathname = usePathname();
  const { role } = useMember();
  const mark = useRef<HTMLSpanElement>(null);
  const markTop = useRef<number | null>(null);

  // The mark is drawn inside the page you are on, then slid in from the last
  // one, so it is right from the first paint and needs no measuring to show.
  useLayoutEffect(() => {
    const top = mark.current?.parentElement?.offsetTop ?? null;
    const from = markTop.current;
    markTop.current = top;
    if (top === null || from === null || top === from) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    mark.current!.animate([{ transform: `translateY(${from - top}px)` }, { transform: "none" }], {
      duration: 250,
      easing: "cubic-bezier(0.22, 0.8, 0.28, 1)",
    });
  }, [pathname]);

  return (
    <nav aria-label={t("nav.menu")} className="relative">
      {navFor(role).map((group, i) => (
        <ul key={group[0].href} className={cn("space-y-0.5", i > 0 && "hairline-t mt-2.5 pt-2.5")}>
          {group.map((item) => {
            const active = isActive(pathname, item);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  prefetch
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  data-tip={t(item.labelKey)}
                  className={cn(
                    ROW,
                    "relative h-12 lg:h-10",
                    active ? "text-ink font-semibold" : "text-muted hover:text-ink hover:bg-cream/60",
                  )}
                >
                  {active && <span ref={mark} aria-hidden className="absolute inset-0 rounded-btn bg-cream" />}
                  <item.icon size={20} className="relative shrink-0" />
                  <RailLabel className="relative">{t(item.labelKey)}</RailLabel>
                </Link>
              </li>
            );
          })}
        </ul>
      ))}
    </nav>
  );
}

/**
 * The wordmark itself, SVG first since every browser in use renders it; the
 * PNG only covers a `<picture>` source that can't decode SVG at all.
 */
export function Logo({ className }: { className?: string }) {
  const t = useT();
  return (
    <picture>
      <source srcSet="/logo.svg" type="image/svg+xml" />
      <img src="/logo.png" alt={t("app.name")} className={cn("w-auto", className)} />
    </picture>
  );
}

/** Logo and "ERP", left to right in both languages, always the way home. */
export function Brand({ className }: { className?: string }) {
  return (
    <Link href="/" dir="ltr" className={cn("flex items-center gap-2.5 h-11", className)}>
      <Logo className="h-[23px]" />
      <span className="text-base font-medium text-brand leading-none">ERP</span>
    </Link>
  );
}

/** Hover this long before the first name appears; the next ones are instant. */
const TIP_DELAY = 400;

/**
 * Folds to a strip of icons and stays how it was left. After "Collapsible
 * sidebar" by xevrion (21st.dev), on CSS transitions instead of a motion
 * library. Every icon keeps its place while the width changes: 10px of padding
 * and 12px in the row put its centre in the middle of the 64px strip.
 */
export function Sidebar({ startFolded }: { startFolded: boolean }) {
  const t = useT();
  const [folded, setFolded] = useState(startFolded);
  const [tip, setTip] = useState({ text: "", top: 0, open: false });
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function hideTip() {
    clearTimeout(timer.current);
    setTip((x) => (x.open ? { ...x, open: false } : x));
  }

  function showTip(target: EventTarget, now: boolean) {
    const row = folded ? (target as Element).closest<HTMLElement>("[data-tip]") : null;
    // A row whose own menu is open needs no name over it.
    if (!row || row.getAttribute("aria-expanded") === "true") return hideTip();
    clearTimeout(timer.current);
    const show = () => {
      const box = row.getBoundingClientRect();
      setTip({ text: row.dataset.tip!, top: box.top + box.height / 2, open: true });
    };
    if (now || tip.open) show();
    else timer.current = setTimeout(show, TIP_DELAY);
  }

  function toggle() {
    hideTip();
    document.cookie = `${RAIL_COOKIE}=${folded ? "open" : "folded"}; path=/; max-age=31536000; samesite=lax`;
    setFolded(!folded);
  }

  const toggleLabel = t(folded ? "nav.expand" : "nav.collapse");

  return (
    <aside
      data-folded={folded || undefined}
      onPointerOver={(e) => e.pointerType !== "touch" && showTip(e.target, false)}
      onPointerLeave={hideTip}
      onPointerDown={hideTip}
      onFocus={(e) => e.target.matches(":focus-visible") && showTip(e.target, true)}
      onBlur={hideTip}
      className={cn(
        "group/rail hidden lg:flex flex-col shrink-0 bg-rail shadow-rail h-dvh sticky top-0 z-10 no-print",
        "transition-[width] duration-[280ms] ease-[var(--ease-settle)]",
        folded ? "w-16" : "w-60",
      )}
    >
      <div className="p-2.5 pt-3 space-y-1">
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!folded}
          aria-label={toggleLabel}
          data-tip={folded ? toggleLabel : undefined}
          title={folded ? undefined : toggleLabel}
          className="grid place-items-center w-11 h-10 rounded-btn text-muted hover:text-ink hover:bg-cream/60 transition-colors"
        >
          <IconSidebar size={20} className="rtl:-scale-x-100" />
        </button>
        <button
          type="button"
          onClick={openSearch}
          data-tip={t("action.search")}
          className={cn(ROW, "w-full h-10 text-muted hover:text-ink hover:bg-cream/60")}
        >
          <IconSearch size={20} className="shrink-0" />
          <RailLabel className="flex-1 flex items-center justify-between">
            {t("action.search")}
            <kbd dir="ltr" className="font-sans font-normal text-2xs text-faint">
              Ctrl K
            </kbd>
          </RailLabel>
        </button>
        <BellMenu variant="sidebar" />
        <QuickCreate />
      </div>
      <div
        onScroll={hideTip}
        className="overflow-y-auto overflow-x-hidden flex-1 px-2.5 pb-3 group-data-[folded]/rail:[scrollbar-width:none]"
      >
        <NavList />
      </div>
      <div className="p-2.5 hairline-t">
        <UserMenu variant="sidebar" />
      </div>
      {/* Outside the scrolling list, which would cut it off. */}
      <span
        aria-hidden
        style={{ top: tip.top }}
        className={cn(
          "pointer-events-none fixed start-[72px] z-40 -translate-y-1/2 flex items-center h-8 px-2.5 rounded-sm bg-ink text-surface text-2xs font-medium whitespace-nowrap",
          "origin-left rtl:origin-right transition-[opacity,scale] duration-100 ease-out",
          tip.open ? "opacity-100" : "opacity-0 scale-95",
        )}
      >
        {tip.text}
      </span>
    </aside>
  );
}
