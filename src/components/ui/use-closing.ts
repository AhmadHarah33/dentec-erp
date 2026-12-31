"use client";

import { useEffect, useRef, useState } from "react";

/** Matches `--dur-glide`, the longest closing animation in globals.css. */
const CLOSE_MS = 220;

/**
 * Keeps a panel on screen while it animates away, showing what it last held:
 * the record behind it is usually gone from state by then.
 */
export function useClosing<T>(open: boolean, view: T): { shown: boolean; view: T } {
  const [shown, setShown] = useState(open);
  const last = useRef(view);
  if (open && !shown) setShown(true);

  useEffect(() => {
    if (open) last.current = view;
  });

  useEffect(() => {
    if (open || !shown) return;
    const timer = setTimeout(() => setShown(false), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [open, shown]);

  return { shown, view: open ? view : last.current };
}
