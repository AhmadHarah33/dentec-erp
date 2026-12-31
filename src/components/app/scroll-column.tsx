"use client";

import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";

/**
 * The page beside the sidebar. On a desktop it scrolls inside itself, so the
 * sidebar never moves; on a phone the window scrolls as usual.
 *
 * The browser only remembers where the window was, so this remembers for the
 * column: a new page starts at its top, Back returns to where you were.
 */
export function ScrollColumn({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const column = useRef<HTMLDivElement>(null);
  const places = useRef(new Map<string, number>());
  const here = useRef(pathname);
  const back = useRef<string | null>(null);

  useEffect(() => {
    const onPop = () => {
      back.current = window.location.pathname;
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useLayoutEffect(() => {
    if (here.current === pathname) return;
    here.current = pathname;
    const el = column.current!;
    const top = back.current === pathname ? (places.current.get(pathname) ?? 0) : 0;
    back.current = null;
    el.scrollTop = top;
    if (el.scrollTop >= top - 1) return;
    // The page is still loading and too short: go there once it has grown.
    const grown = new ResizeObserver(() => {
      el.scrollTop = top;
      if (el.scrollTop >= top - 1) grown.disconnect();
    });
    grown.observe(el.querySelector("main")!);
    const timer = setTimeout(() => grown.disconnect(), 2000);
    return () => {
      clearTimeout(timer);
      grown.disconnect();
    };
  }, [pathname]);

  return (
    <div
      ref={column}
      onScroll={(e) => {
        if (e.target === e.currentTarget) places.current.set(here.current, e.currentTarget.scrollTop);
      }}
      className="app-column relative flex-1 min-w-0 flex flex-col lg:overflow-y-auto lg:overscroll-contain lg:scroll-pt-7"
    >
      {children}
    </div>
  );
}
