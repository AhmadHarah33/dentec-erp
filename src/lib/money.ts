/**
 * The only place money math lives. Every total, tax figure and currency
 * conversion in the app comes from here, so a rounding decision is made once.
 */

import { intlTag } from "./intl";
import type {
  CurrencyCode,
  DiscountKind,
  DocumentLine,
  Settings,
} from "./data/types";

/** Round to 2dp without the float drift of `Math.round(x * 100) / 100`. */
export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export interface DocumentTotals {
  /** Sum of line amounts after per-line discounts, before the document discount. */
  subtotal: number;
  /** The document-level discount, resolved to an absolute amount. */
  discount: number;
  /** Taxable base: subtotal minus the document discount. */
  net: number;
  tax: number;
  total: number;
  lines: LineTotals[];
}

export interface LineTotals {
  id: string;
  /** qty × price, before any discount. */
  gross: number;
  /** After the per-line discount. */
  net: number;
  /** After this line takes its share of the document discount. */
  taxable: number;
  tax: number;
  total: number;
}

/**
 * Compute a document's totals.
 *
 * The document-level discount is spread across lines in proportion to their
 * value before tax is applied. This matters because lines can carry different
 * VAT rates — discounting the total and then taxing it would quietly move
 * money between tax bands.
 */
export function computeTotals(
  lines: DocumentLine[],
  discountKind: DiscountKind,
  discountValue: number,
): DocumentTotals {
  const nets = lines.map((l) => {
    const gross = l.qty * l.unitPrice;
    const net = gross * (1 - (l.discountPercent || 0) / 100);
    return { line: l, gross, net };
  });

  const subtotal = nets.reduce((s, n) => s + n.net, 0);

  let discount =
    discountKind === "percent"
      ? subtotal * ((discountValue || 0) / 100)
      : discountValue || 0;
  // A discount can never exceed the subtotal, however it was entered.
  discount = Math.min(Math.max(discount, 0), subtotal);

  const factor = subtotal > 0 ? (subtotal - discount) / subtotal : 0;

  const lineTotals: LineTotals[] = nets.map(({ line, gross, net }) => {
    const taxable = net * factor;
    const tax = taxable * ((line.taxRate || 0) / 100);
    return {
      id: line.id,
      gross: round2(gross),
      net: round2(net),
      taxable: round2(taxable),
      tax: round2(tax),
      total: round2(taxable + tax),
    };
  });

  const tax = round2(lineTotals.reduce((s, l) => s + l.tax, 0));
  const net = round2(subtotal - discount);

  return {
    subtotal: round2(subtotal),
    discount: round2(discount),
    net,
    tax,
    total: round2(net + tax),
    lines: lineTotals,
  };
}

/**
 * Totals grouped by VAT rate — one row per band.
 *
 * Both the printed document and the UBL-TR payload have to state tax per
 * rate, not just as a single figure: a document mixing 10 % and 20 % KDV
 * files as two `TaxSubtotal` entries, and a reader checking the paper copy
 * needs to see the same split. Derived from `computeTotals` so the bands can
 * never disagree with the grand total.
 */
export interface TaxBand {
  rate: number;
  /** Taxable base in this band, after the document discount is spread. */
  taxable: number;
  tax: number;
}

export function taxBreakdown(
  lines: DocumentLine[],
  totals: DocumentTotals,
): TaxBand[] {
  const byRate = new Map<number, { taxable: number; tax: number }>();

  for (const line of lines) {
    const computed = totals.lines.find((l) => l.id === line.id);
    if (!computed) continue;
    const rate = line.taxRate || 0;
    const band = byRate.get(rate) ?? { taxable: 0, tax: 0 };
    band.taxable += computed.taxable;
    band.tax += computed.tax;
    byRate.set(rate, band);
  }

  return [...byRate.entries()]
    .map(([rate, b]) => ({
      rate,
      taxable: round2(b.taxable),
      tax: round2(b.tax),
    }))
    .sort((a, b) => a.rate - b.rate);
}

/* ------------------------------------------------------------------ */
/* Currency                                                            */
/* ------------------------------------------------------------------ */

/** Convert a document amount into base currency using its frozen rate. */
export function toBase(amount: number, fxRate: number): number {
  return round2(amount * (fxRate || 1));
}

export function rateFor(settings: Settings, code: CurrencyCode): number {
  if (code === settings.baseCurrency) return 1;
  return settings.currencies.find((c) => c.code === code)?.rate ?? 1;
}

/**
 * A rate as people say it. Rates are stored as "one unit in the main
 * currency", which for a small currency is 0.00636…; nobody says that, so one
 * dollar's worth is shown instead.
 */
export function shownRate(code: CurrencyCode, base: CurrencyCode, rate: number) {
  const turned = SMALL.has(code) && !SMALL.has(base);
  const value = turned ? (rate > 0 ? 1 / rate : 0) : rate;
  return { turned, value: Number(value.toPrecision(8)), one: turned ? base : code, other: turned ? code : base };
}

export function rateFromShown(value: number, turned: boolean): number {
  return turned ? (value > 0 ? 1 / value : 0) : value;
}

/** Currencies quoted as "how many to a dollar". */
const SMALL = new Set<CurrencyCode>(["SYP", "TRY", "SAR", "AED"]);

const CURRENCY_DECIMALS: Partial<Record<CurrencyCode, number>> = {
  SYP: 0,
};

/**
 * Format money for display. Digits are kept Latin (`-u-nu-latn`) even in
 * Arabic: the whole app aligns numbers in tabular columns, and mixing
 * Arabic-Indic digits into that breaks the alignment users rely on when
 * scanning a price list.
 */
/**
 * The symbol printed for each currency. Intl's own choice is inconsistent
 * across locales and runtimes — Arabic gets "US$", and Node's ICU prints the
 * Syrian pound as a bare "£" — so the app decides once, here.
 */
const CURRENCY_SYMBOL: Record<CurrencyCode, string> = {
  USD: "$",
  EUR: "€",
  TRY: "₺",
  SAR: "ر.س",
  AED: "د.إ",
  SYP: "ل.س",
};

/** Bidi control marks Intl injects; `.num` already isolates the run. */
const BIDI_MARKS = /[\u200e\u200f\u061c]/g;
const ARABIC_LETTER = /[\u0600-\u06ff]/;
const RLM = "\u200f";

/**
 * Formats with Intl for grouping, decimals and symbol placement, then swaps
 * Intl's currency token for ours. Placement stays the locale's: Arabic puts
 * the symbol after the figure, Turkish before it.
 */
function withSymbol(
  amount: number,
  currency: CurrencyCode,
  locale: string,
  options: Intl.NumberFormatOptions,
): string {
  return new Intl.NumberFormat(intlTag(locale), {
    style: "currency",
    currency,
    ...options,
  })
    .formatToParts(amount)
    .map((part) => (part.type === "currency" ? CURRENCY_SYMBOL[currency] ?? part.value : part.value))
    .join("")
    .replace(BIDI_MARKS, "")
    .replace(/\s+/g, " ")
    // English puts a space after some symbols and not others: ₺ 100 but $100.
    .replace(/^(-?[$€₺]) /, "$1")
    .trim();
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  locale = "ar",
): string {
  const decimals = CURRENCY_DECIMALS[currency] ?? 2;
  return withSymbol(amount || 0, currency, locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Money to look over, not to check: whole units, so big figures stay short. */
export function formatMoneyWhole(amount: number, currency: CurrencyCode, locale = "ar"): string {
  return withSymbol(Math.round(amount || 0), currency, locale, { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

/**
 * Money for a KPI tile: 556,833.00 $ becomes 556.8 ألف $ (556,8 B ₺ in
 * Turkish).
 *
 * Only for figures that are being scanned, never for figures that are being
 * checked — tables, documents and reports always use `formatMoney`, because a
 * rounded total on an invoice is a wrong total.
 *
 * The Arabic form contains a word, so it must render right-to-left; `.num`
 * uses `unicode-bidi: plaintext`, which takes the direction from the first
 * strong character — the leading RLM kept here for exactly that reason.
 */
export function formatMoneyCompact(
  amount: number,
  currency: CurrencyCode,
  locale = "ar",
): string {
  const n = amount || 0;
  // Below 10,000 the full figure is short enough to read, and compacting it
  // loses precision for no gain in width.
  if (Math.abs(n) < 10_000) return formatMoney(n, currency, locale);
  const text = withSymbol(n, currency, locale, {
    notation: "compact",
    // Node and browsers disagree on "71" against "71.0"; pin it, or the page
    // re-renders on load.
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
  return ARABIC_LETTER.test(text) ? RLM + text : text;
}

/** A bare compact figure — for chart axis ticks, where the currency is implied. */
export function formatNumberCompact(n: number, locale = "ar"): string {
  return new Intl.NumberFormat(intlTag(locale), {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n || 0);
}

export function formatNumber(n: number, locale = "ar", decimals = 2): string {
  return new Intl.NumberFormat(intlTag(locale), {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  }).format(n || 0);
}
