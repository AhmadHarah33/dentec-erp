"use client";

import { useEffect } from "react";

/** Asks to print once the page and its fonts are there. */
export function PrintNow() {
  useEffect(() => {
    let live = true;
    document.fonts.ready.then(() => live && window.print());
    return () => {
      live = false;
    };
  }, []);
  return null;
}
