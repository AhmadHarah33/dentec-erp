"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

/**
 * Sibling pages that belong to one subject, shown as text tabs under the page
 * header — stock and its ledger, settings and its lists.
 *
 * A tab is a real link, not a client-side toggle: each view keeps its own URL,
 * so it can be bookmarked, opened in a new tab, and reached by the back
 * button. The strip scrolls sideways rather than wrapping, which keeps it one
 * line tall on a phone.
 */
export function PageTabs({ tabs }: { tabs: { href: string; label: string }[] }) {
  const pathname = usePathname();
  const current = useRef<HTMLAnchorElement>(null);

  // On a phone the open tab can sit past the edge of the strip. Only the strip
  // moves: scrollIntoView would also pull the page up to it.
  useEffect(() => {
    const tab = current.current?.getBoundingClientRect();
    const strip = current.current?.closest("[data-strip]");
    if (!tab || !strip) return;
    const box = strip.getBoundingClientRect();
    strip.scrollBy({ left: tab.left + tab.width / 2 - (box.left + box.width / 2) });
  }, [pathname]);

  return (
    <div data-strip className="-mx-4 lg:mx-0 px-4 lg:px-0 mb-3 pb-1.5 hairline-b overflow-x-auto no-print [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="inline-flex items-center gap-0.5 sm:gap-1">
        {tabs.map((tab) => {
          const active = pathname === tab.href;
          return (
            <Link
              key={tab.href}
              ref={active ? current : undefined}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "hit h-9 px-2 sm:px-3 rounded-sm text-xs whitespace-nowrap transition-colors grid place-items-center",
                active
                  ? "bg-sunken text-ink font-semibold"
                  : "text-muted hover:text-ink",
              )}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
