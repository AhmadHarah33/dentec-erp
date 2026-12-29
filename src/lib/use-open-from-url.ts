"use client";

import { useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * Runs `open` when the page is reached with `?new=<what>`, then clears the
 * query, so a quick action can land on a page with its form already open and
 * a refresh does not open it again.
 */
export function useOpenFromUrl(what: string, open: () => void) {
  const wanted = useSearchParams().get("new") === what;
  const pathname = usePathname();
  const latest = useRef(open);
  latest.current = open;

  useEffect(() => {
    if (!wanted) return;
    latest.current();
    window.history.replaceState(null, "", pathname);
  }, [wanted, pathname]);
}
