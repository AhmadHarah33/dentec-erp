/**
 * The cash box, in rules and numbers. Pure.
 *
 * Real money of several currencies lies in it, so each currency has its own
 * balance and they are never added together without a rate. A balance is
 * worked out, never stored: cash payments, cash expenses and the box's own
 * entries (counts, money in and out, exchanges).
 */

import type { CurrencyCode, Database, ID, ISODate } from "./data/types";
import { today } from "./dates";
import { rateFor, round2 } from "./money";

export type CashLineKind = "payment" | "expense" | "count" | "in" | "out" | "exchange";

export interface CashLine {
  id: ID;
  date: ISODate;
  createdAt: string;
  kind: CashLineKind;
  currency: CurrencyCode;
  /** Signed: what it did to the box. */
  amount: number;
  /** The customer, the supplier, or the reason. */
  label: string;
  /** Who took or gave the money, when recorded. */
  who: string;
  /** The balance of its own currency after it. */
  balance: number;
}

/** Every movement of cash up to `now`, oldest first, each with the balance after it. */
export function cashLines(db: Database, now: ISODate = today()): CashLine[] {
  const party = new Map([...db.customers, ...db.suppliers].map((p) => [p.id, p.name]));
  const user = new Map(db.users.map((u) => [u.id, u.name]));
  const name = (id?: ID | null) => (id ? (user.get(id) ?? "") : "");

  const lines: Omit<CashLine, "balance">[] = [
    ...db.payments
      .filter((p) => p.method === "cash")
      .map((p) => ({
        id: p.id,
        date: p.date,
        createdAt: p.createdAt,
        kind: "payment" as const,
        currency: p.currency,
        amount: p.direction === "in" ? p.amount : -p.amount,
        label: party.get(p.partyId) ?? "",
        who: "",
      })),
    ...db.expenses
      .filter((e) => e.method === "cash")
      .map((e) => ({
        id: e.id,
        date: e.date,
        createdAt: e.createdAt,
        kind: "expense" as const,
        currency: e.currency,
        amount: -e.amount,
        label: e.description,
        who: name(e.spentById),
      })),
    ...db.cashEntries.map((c) => ({
      id: c.id,
      date: c.date,
      createdAt: c.createdAt,
      kind: c.kind,
      currency: c.currency,
      amount: c.amount,
      label: c.note,
      who: name(c.byId),
    })),
  ];

  const running = new Map<CurrencyCode, number>();
  return lines
    .filter((l) => l.date <= now)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt))
    .map((l) => {
      const balance = round2((running.get(l.currency) ?? 0) + l.amount);
      running.set(l.currency, balance);
      return { ...l, balance };
    });
}

export interface CashBalance {
  currency: CurrencyCode;
  amount: number;
  /** In the main currency, at today's rate. */
  base: number;
  /** When the box was last counted; null if it never was. */
  countedOn: ISODate | null;
}

/** What should be in the box now, by currency: the main one first, then every other in use. */
export function cashBalances(db: Database, now: ISODate = today()): CashBalance[] {
  const total = new Map<CurrencyCode, number>();
  for (const l of cashLines(db, now)) total.set(l.currency, l.balance);
  const main = db.settings.baseCurrency;
  const codes = new Set<CurrencyCode>([main, ...db.settings.currencies.map((c) => c.code), ...total.keys()]);
  return [...codes].map((currency) => {
    const amount = total.get(currency) ?? 0;
    const counts = db.cashEntries.filter((c) => c.kind === "count" && c.currency === currency).map((c) => c.date);
    return {
      currency,
      amount,
      base: round2(amount * rateFor(db.settings, currency)),
      countedOn: counts.sort().at(-1) ?? null,
    };
  });
}
