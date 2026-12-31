export const TOUCH_QUERY = "(pointer: coarse)";

/** A phone or tablet, worked with a finger. */
export function isTouch(): boolean {
  return typeof window !== "undefined" && window.matchMedia(TOUCH_QUERY).matches;
}
