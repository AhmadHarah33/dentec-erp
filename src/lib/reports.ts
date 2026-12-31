/**
 * The figures behind the reports. Pure, so they can be checked without a page.
 * Profit is worked out exactly as on the manager's dashboard: what was sold
 * before tax, less what the goods cost on the day, less the expenses.
 */

import type { Database, ExpenseCategory, ID, ISODate } from "./data/types";
import { lineCosts, repairPartCosts } from "./costs";
import { daysBetween, today } from "./dates";
import { computeTotals, round2, toBase } from "./money";
import { expenseBase, isLive } from "./queries";
import { buildStockIndex, onHand } from "./stock";

export interface ProfitRow {
  key: "sales" | "goods" | "gross" | "expenses" | "net" | ExpenseCategory;
  /** One figure a month, January first. */
  months: number[];
  total: number;
}

export function profitByMonth(db: Database, year: number): ProfitRow[] {
  const line = () => Array<number>(12).fill(0);
  const month = (d: ISODate) => (d.startsWith(`${year}-`) ? Number(d.slice(5, 7)) - 1 : -1);
  const cost = lineCosts(db);
  const sales = line();
  const goods = line();
  for (const inv of db.salesInvoices) {
    const m = month(inv.date);
    if (m < 0 || !isLive(inv)) continue;
    sales[m] += toBase(computeTotals(inv.lines, inv.discountKind, inv.discountValue).net, inv.fxRate);
    for (const l of inv.lines) goods[m] += cost(inv.id, l);
  }
  for (const part of repairPartCosts(db)) {
    const m = month(part.date);
    if (m >= 0) goods[m] += part.cost;
  }
  const spent = new Map<ExpenseCategory, number[]>();
  for (const e of db.expenses) {
    const m = month(e.date);
    if (m < 0) continue;
    const row = spent.get(e.category) ?? line();
    row[m] += expenseBase(e);
    spent.set(e.category, row);
  }
  const sum = (rows: number[][]) => line().map((_, i) => rows.reduce((s, r) => s + r[i], 0));
  const gross = sales.map((v, i) => v - goods[i]);
  const expenses = sum([...spent.values()]);
  const row = (key: ProfitRow["key"], months: number[]): ProfitRow => ({
    key,
    months: months.map(round2),
    total: round2(months.reduce((a, b) => a + b, 0)),
  });
  return [
    row("sales", sales),
    row("goods", goods),
    row("gross", gross),
    // The largest first.
    ...[...spent].map(([c, months]) => row(c, months)).sort((a, b) => b.total - a.total),
    row("expenses", expenses),
    row("net", gross.map((v, i) => v - expenses[i])),
  ];
}

/** Years that have anything to report, newest first; always this one. */
export function reportYears(db: Database): number[] {
  const years = [...db.salesInvoices.filter(isLive), ...db.expenses].map((x) => Number(x.date.slice(0, 4)));
  return [...new Set([Number(today().slice(0, 4)), ...years])].sort((a, b) => b - a);
}

export type SalesBy = "item" | "customer" | "seller";
export interface SalesRow {
  id: ID;
  invoices: number;
  units: number;
  /** Before tax, after discounts. */
  net: number;
  /** Zero for a role that may not see cost: pass items without it. */
  cost: number;
}

/**
 * What was sold in a period, added up by item, customer or seller. An empty id
 * is "none written". A repair's parts are charged to its invoice; parts that
 * were never billed are in the profit report only.
 */
export function salesBy(db: Pick<Database, "salesInvoices" | "items" | "stockMoves" | "serviceJobs">, by: SalesBy, from: ISODate, to: ISODate): SalesRow[] {
  const cost = lineCosts(db);
  const billedOn = new Map(db.serviceJobs.flatMap((j) => (j.invoiceId ? [[j.id, j.invoiceId] as const] : [])));
  const parts = new Map<ID, number>();
  for (const part of repairPartCosts(db)) {
    const invoice = billedOn.get(part.jobId);
    if (invoice) parts.set(invoice, (parts.get(invoice) ?? 0) + part.cost);
  }
  const rows = new Map<ID, SalesRow & { seen: Set<ID> }>();
  const rowOf = (id: ID) => {
    const row = rows.get(id) ?? { id, invoices: 0, units: 0, net: 0, cost: 0, seen: new Set<ID>() };
    rows.set(id, row);
    return row;
  };
  for (const inv of db.salesInvoices) {
    if (!isLive(inv) || inv.date < from || inv.date > to) continue;
    const totals = computeTotals(inv.lines, inv.discountKind, inv.discountValue);
    inv.lines.forEach((l, i) => {
      const row = rowOf((by === "item" ? l.itemId : by === "customer" ? inv.customerId : inv.sellerId) ?? "");
      row.seen.add(inv.id);
      row.units += l.qty;
      row.net += toBase(totals.lines[i].taxable, inv.fxRate);
      row.cost += cost(inv.id, l);
    });
    const fitted = parts.get(inv.id);
    if (fitted) rowOf((by === "item" ? null : by === "customer" ? inv.customerId : inv.sellerId) ?? "").cost += fitted;
  }
  return [...rows.values()]
    .map(({ seen, ...r }) => ({ ...r, invoices: seen.size, net: round2(r.net), cost: round2(r.cost) }))
    .sort((a, b) => b.net - a.net);
}

export interface StockRow {
  id: ID;
  qty: number;
  cost: number;
  value: number;
  /** Days since it last moved; null when it never has. */
  idle: number | null;
}

export function stockReport(db: Pick<Database, "items" | "stockMoves">, now: ISODate = today()): StockRow[] {
  const index = buildStockIndex(db.stockMoves);
  return db.items
    .map((i) => {
      const qty = onHand(index, i.id);
      const last = index.lastMove.get(i.id);
      return { id: i.id, qty, cost: i.cost, value: round2(qty * i.cost), idle: last ? Math.max(0, daysBetween(last, now)) : null };
    })
    .filter((r) => r.qty > 0)
    .sort((a, b) => b.value - a.value || b.qty - a.qty);
}
