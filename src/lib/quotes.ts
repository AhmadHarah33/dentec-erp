/** Quotes in rules and numbers. Pure, so the browser may use it too. */

import type { Database, ISODate, Quote, QuoteStatus } from "./data/types";
import { daysBetween, today } from "./dates";
import { computeTotals, toBase } from "./money";

/** What a person sees. "Expired" is worked out from the date, never stored. */
export type QuoteState = QuoteStatus | "expired";

export const QUOTE_STATES: QuoteState[] = ["draft", "sent", "expired", "accepted", "declined"];

/** How long an offer holds unless its writer says otherwise. */
export const QUOTE_DAYS = 15;

export function quoteState(q: Pick<Quote, "status" | "validUntil">, now: ISODate = today()): QuoteState {
  return q.status === "sent" && q.validUntil < now ? "expired" : q.status;
}

/** Not answered yet: it can still be changed, sent again or made an invoice. */
export function isOpen(q: Pick<Quote, "status">): boolean {
  return q.status === "draft" || q.status === "sent";
}

export function quoteTotalBase(q: Quote): number {
  return toBase(computeTotals(q.lines, q.discountKind, q.discountValue).total, q.fxRate);
}

export interface OpenQuote {
  quote: Quote;
  total: number;
  state: QuoteState;
  /** Days until it ends; negative once it has. */
  daysLeft: number;
}

/** Quotes nobody has answered, the soonest to end first. */
export function openQuotes(db: Database, now: ISODate = today()): OpenQuote[] {
  return db.quotes
    .filter(isOpen)
    .map((quote) => ({
      quote,
      total: quoteTotalBase(quote),
      state: quoteState(quote, now),
      daysLeft: daysBetween(now, quote.validUntil),
    }))
    .sort((a, b) => a.daysLeft - b.daysLeft || a.quote.number.localeCompare(b.quote.number));
}
