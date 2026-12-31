/**
 * The sales page: do we have it, what is not finished, and whom to call. Pure,
 * and free of cost: sales may see prices but not what things cost Dentec.
 */

import type { Customer, Database, ID, ISODate, SalesInvoice } from "./data/types";
import { unpaidInvoices } from "./accountant";
import { addDays, daysBetween, today } from "./dates";
import { round2 } from "./money";
import { invoiceTotalBase, isLive } from "./queries";
import { buildStockIndex, onHand, stockHealth, type StockHealth } from "./stock";

/** A customer who has bought nothing for this long is worth a call. */
export const QUIET_DAYS = 60;

export interface Sellable {
  itemId: ID;
  qty: number;
  health: StockHealth;
  /** Ordered and not here yet; `date` is the first to arrive. */
  coming: { qty: number; date: ISODate } | null;
}

/** Everything that can be sold, what sold most in the last 90 days first. */
export function sellable(db: Database, now: ISODate = today()): Sellable[] {
  const index = buildStockIndex(db.stockMoves);
  const from = addDays(now, -90);
  const sold = new Map<ID, number>();
  for (const inv of db.salesInvoices) {
    if (!isLive(inv) || inv.date < from) continue;
    for (const l of inv.lines) if (l.itemId) sold.set(l.itemId, (sold.get(l.itemId) ?? 0) + l.qty);
  }
  const coming = new Map<ID, { qty: number; date: ISODate }>();
  for (const order of db.purchaseOrders) {
    if (order.status !== "ordered" && order.status !== "partial") continue;
    for (const l of order.lines) {
      const left = l.qty - (l.receivedQty ?? 0);
      if (!l.itemId || left <= 0) continue;
      const seen = coming.get(l.itemId);
      coming.set(l.itemId, {
        qty: round2((seen?.qty ?? 0) + left),
        date: seen && seen.date < order.expectedDate ? seen.date : order.expectedDate,
      });
    }
  }
  return db.items
    .filter((i) => i.active)
    .map((i) => {
      const qty = onHand(index, i.id);
      return { itemId: i.id, qty, health: stockHealth(qty, i.minStock), coming: coming.get(i.id) ?? null };
    })
    .sort((a, b) => (sold.get(b.itemId) ?? 0) - (sold.get(a.itemId) ?? 0));
}

/** Invoices started and never issued, the oldest first. */
export function openDrafts(db: Database, now: ISODate = today()): { invoice: SalesInvoice; total: number; days: number }[] {
  return db.salesInvoices
    .filter((i) => i.status === "draft")
    .map((invoice) => ({ invoice, total: invoiceTotalBase(invoice), days: daysBetween(invoice.date, now) }))
    .sort((a, b) => b.days - a.days);
}

export interface QuietCustomer {
  customer: Customer;
  /** Null when they have never bought. */
  last: ISODate | null;
  /** Past its due date and unpaid: good to know before offering more. */
  overdue: number;
}

/** Customers with no purchase for `QUIET_DAYS`, the longest quiet first; those who never bought come last. */
export function quietCustomers(db: Database, now: ISODate = today()): QuietCustomer[] {
  const last = new Map<ID, ISODate>();
  for (const i of db.salesInvoices) {
    if (isLive(i) && i.date > (last.get(i.customerId) ?? "")) last.set(i.customerId, i.date);
  }
  const overdue = new Map<ID, number>();
  for (const r of unpaidInvoices(db, now)) {
    if (r.late > 0) overdue.set(r.invoice.customerId, round2((overdue.get(r.invoice.customerId) ?? 0) + r.amount));
  }
  return db.customers
    .filter((c) => c.active)
    .map((customer) => ({ customer, last: last.get(customer.id) ?? null, overdue: overdue.get(customer.id) ?? 0 }))
    .filter((r) => !r.last || daysBetween(r.last, now) >= QUIET_DAYS)
    .sort((a, b) => (a.last ?? "9999").localeCompare(b.last ?? "9999"));
}

/** One spelling for the letters people type interchangeably, Arabic and Turkish. */
export function fold(s: string): string {
  return s
    .replace(/[İIı]/g, "i")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u064b-\u0655\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim();
}

/** Every word typed must be found; the order does not matter. */
export function found(haystack: string, query: string): boolean {
  return fold(query)
    .split(/\s+/)
    .every((w) => haystack.includes(w));
}
