/**
 * The Intl tag for an interface language: Gregorian dates and Latin digits in
 * all of them. English is the British kind, so 03/10/2026 is 3 October on
 * every screen whatever the language; the American order would swap them.
 */
export function intlTag(locale: string): string {
  return `${locale === "en" ? "en-GB" : locale}-u-ca-gregory-nu-latn`;
}
