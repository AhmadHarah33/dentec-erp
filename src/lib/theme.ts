/**
 * The company's own button colour. One colour is chosen; the darker, paler and
 * line versions are worked out from it, so every button, link and chart stays
 * one family.
 */

export const DEFAULT_ACCENT = "#27388c";

/** Ready colours, all dark enough for white writing. */
export const ACCENTS = [
  DEFAULT_ACCENT,
  "#1f6feb",
  "#0f766e",
  "#15803d",
  "#7c3aed",
  "#be185d",
  "#c2410c",
  "#37352f",
] as const;

export const isHex = (x: string) => /^#[0-9a-f]{6}$/i.test(x);

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
const mix = (hex: string, other: number, amount: number) =>
  toHex(channels(hex).map((c) => c + (other - c) * amount));

/** Contrast of a colour against white, by the WCAG formula. */
export function contrastOnWhite(hex: string): number {
  const [r, g, b] = channels(hex).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/** The nearest shade white writing can be read on. */
export function readableAccent(hex: string): string {
  let shade = isHex(hex) ? hex.toLowerCase() : DEFAULT_ACCENT;
  while (contrastOnWhite(shade) < 4.6) shade = mix(shade, 0, 0.06);
  return shade;
}

/** CSS that applies the colour, or "" for the default. */
export function accentCss(hex: string | undefined): string {
  if (!hex || !isHex(hex) || hex.toLowerCase() === DEFAULT_ACCENT) return "";
  const accent = readableAccent(hex);
  return (
    `:root{--color-accent:${accent};--color-accent-strong:${mix(accent, 0, 0.2)};` +
    `--color-accent-soft:${mix(accent, 255, 0.88)};--color-accent-line:${mix(accent, 255, 0.7)}}`
  );
}
