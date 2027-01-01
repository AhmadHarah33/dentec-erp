/** Names with numbers in them: M50 comes before M100. */
export function compareNames(a: string, b: string, locale: string): number {
  return a.localeCompare(b, locale, { numeric: true });
}
