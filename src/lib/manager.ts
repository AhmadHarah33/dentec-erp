/**
 * The manager's dashboard in numbers: is the company making money, and is
 * anything stuck. Pure, so the figures can be checked without a page.
 *
 * "Sales" here is the same figure as everywhere else, tax included, which is
 * why tax has a share of its own on the way out.
 */

import type { Database, ExpenseCategory, ID, Item, ISODate, ServiceJob, ServiceStatus } from "./data/types";
import { lineCosts, repairPartCosts } from "./costs";
import { computeTotals, round2, toBase } from "./money";
import { addDays, addMonths, daysBetween, isInMonth, lastMonths, startOfMonth, today } from "./dates";
import { expenseBase, invoiceTotalBase, isLive, paymentBase, purchaseTotalBase } from "./queries";
import { partPrice } from "./service";

/* ------------------------------------------------------------------ */
/* Where the money came from, and where it went                        */
/* ------------------------------------------------------------------ */

export type SourceKey = "machines" | "parts" | "repairs" | "other" | "loss";
export type UseKey = "goods" | "tax" | `expense.${ExpenseCategory}` | "profit";

export interface MoneyFlow {
  sales: number;
  /** Goods, tax and expenses together. */
  spent: number;
  /** Negative when more went out than was sold. */
  profit: number;
  /** Both sides add up to the same total; a loss is what covers the gap. */
  sources: { key: SourceKey; value: number }[];
  uses: { key: UseKey; value: number }[];
}

/** Expense types drawn by name; the smaller ones are added to "other". */
const NAMED_EXPENSES = 3;

export function moneyFlow(db: Database, from: ISODate, to: ISODate = today()): MoneyFlow {
  const within = (d: ISODate) => d >= from && d <= to;
  const items = new Map(db.items.map((i) => [i.id, i]));
  const cost = lineCosts(db);
  const repairInvoices = new Set(db.serviceJobs.map((j) => j.invoiceId).filter(Boolean));

  const income = { machines: 0, parts: 0, repairs: 0, other: 0 };
  let sales = 0;
  let tax = 0;
  let goods = 0;
  for (const inv of db.salesInvoices) {
    if (!isLive(inv) || !within(inv.date)) continue;
    const totals = computeTotals(inv.lines, inv.discountKind, inv.discountValue);
    sales += toBase(totals.total, inv.fxRate);
    tax += toBase(totals.tax, inv.fxRate);
    inv.lines.forEach((line, i) => {
      const item = line.itemId ? items.get(line.itemId) : undefined;
      const kind = repairInvoices.has(inv.id)
        ? "repairs"
        : item?.itemType === "product"
          ? "machines"
          : item
            ? "parts"
            : "other";
      income[kind] += toBase(totals.lines[i].total, inv.fxRate);
      goods += cost(inv.id, line);
    });
  }
  for (const part of repairPartCosts(db)) if (within(part.date)) goods += part.cost;

  const byType = new Map<ExpenseCategory, number>();
  for (const e of db.expenses) {
    if (within(e.date)) byType.set(e.category, (byType.get(e.category) ?? 0) + expenseBase(e));
  }
  const ranked = [...byType].filter(([c]) => c !== "other").sort((a, b) => b[1] - a[1]);
  const rest = ranked.slice(NAMED_EXPENSES).reduce((s, [, v]) => s + v, byType.get("other") ?? 0);
  const expenses = [...ranked.slice(0, NAMED_EXPENSES), ["other", rest] as const];

  const spent = goods + tax + expenses.reduce((s, [, v]) => s + v, 0);
  const profit = round2(sales - spent);
  const some = <T extends { value: number }>(rows: T[]) =>
    rows.map((r) => ({ ...r, value: round2(r.value) })).filter((r) => r.value >= 0.01);

  return {
    sales: round2(sales),
    spent: round2(spent),
    profit,
    sources: some([
      { key: "machines", value: income.machines },
      { key: "parts", value: income.parts },
      { key: "repairs", value: income.repairs },
      { key: "other", value: income.other },
      { key: "loss", value: -profit },
    ]),
    uses: some([
      { key: "goods", value: goods },
      ...expenses.map(([c, value]) => ({ key: `expense.${c}` as const, value })),
      { key: "tax", value: tax },
      { key: "profit", value: profit },
    ]),
  };
}

/* ------------------------------------------------------------------ */
/* Four figures, month by month                                        */
/* ------------------------------------------------------------------ */

export type MetricKey = "sales" | "collected" | "owedToUs" | "weOwe";

export interface Metric {
  key: MetricKey;
  value: number;
  /** Percent against the comparison, absent when there is nothing to compare. */
  change?: number;
  /** One value per month, the last one being this month so far. */
  months: { month: ISODate; value: number }[];
}

const percent = (now: number, before: number) => (before > 0 ? ((now - before) / before) * 100 : undefined);

export function moneyMetrics(db: Database, count = 12, now: ISODate = today()): Metric[] {
  const months = lastMonths(count, now);
  const invoices = db.salesInvoices.filter(isLive).map((i) => ({ ...i, total: invoiceTotalBase(i) }));
  const orders = db.purchaseOrders
    .filter((o) => o.status !== "draft" && o.status !== "cancelled")
    .map((o) => ({ supplierId: o.supplierId, date: o.date, total: purchaseTotalBase(o) }));
  const payments = db.payments.map((p) => ({ ...p, base: paymentBase(p) }));
  const incoming = payments.filter((p) => p.direction === "in");
  const outgoing = payments.filter((p) => p.direction === "out" && p.partyType === "supplier");

  /** What was unpaid at the end of a day, counted as `totalReceivables` does. */
  const owedToUs = (end: ISODate) => {
    const paid = new Map<ID, number>();
    for (const p of incoming) if (p.invoiceId && p.date <= end) paid.set(p.invoiceId, (paid.get(p.invoiceId) ?? 0) + p.base);
    return round2(
      invoices.reduce((s, i) => (i.date <= end ? s + Math.max(round2(i.total - round2(paid.get(i.id) ?? 0)), 0) : s), 0),
    );
  };
  const weOwe = (end: ISODate) => {
    const owed = new Map<ID, number>();
    for (const o of orders) if (o.date <= end) owed.set(o.supplierId, (owed.get(o.supplierId) ?? 0) + o.total);
    for (const p of outgoing) if (p.date <= end) owed.set(p.partyId, (owed.get(p.partyId) ?? 0) - p.base);
    return round2([...owed.values()].reduce((s, v) => s + Math.max(v, 0), 0));
  };

  const during = (rows: { date: ISODate; amount: number }[]) => (month: ISODate) =>
    round2(rows.reduce((s, r) => (isInMonth(r.date, month) ? s + r.amount : s), 0));
  const soldRows = invoices.map((i) => ({ date: i.date, amount: i.total }));
  const collectedRows = incoming.map((p) => ({ date: p.date, amount: p.base }));

  const last = startOfMonth(now);
  // A month in progress is compared with the same days of the month before;
  // against the whole month it would look like a collapse every morning.
  const sameDays = addMonths(now, -1);
  const flow = (key: MetricKey, rows: typeof soldRows): Metric => {
    const points = months.map((month) => ({ month, value: during(rows)(month) }));
    const before = rows.reduce(
      (s, r) => (isInMonth(r.date, sameDays) && r.date <= sameDays ? s + r.amount : s),
      0,
    );
    const value = points[points.length - 1].value;
    return { key, value, change: percent(value, before), months: points };
  };
  const balance = (key: MetricKey, at: (end: ISODate) => number): Metric => {
    const points = months.map((month) => ({
      month,
      value: at(month === last ? "9999-12-31" : addDays(addMonths(month, 1), -1)),
    }));
    const value = points[points.length - 1].value;
    return { key, value, change: percent(value, points[points.length - 2]?.value ?? 0), months: points };
  };

  return [
    flow("sales", soldRows),
    flow("collected", collectedRows),
    balance("owedToUs", owedToUs),
    balance("weOwe", weOwe),
  ];
}

/* ------------------------------------------------------------------ */
/* Repairs                                                             */
/* ------------------------------------------------------------------ */

export type OpenStage = Exclude<ServiceStatus, "delivered">;
export const OPEN_STAGES: OpenStage[] = ["received", "diagnosed", "awaiting_parts", "in_progress", "done"];

/**
 * Days a repair may sit in one stage before it counts as stuck. Parts get
 * three weeks, the delivery time a purchase order starts with.
 */
export const STAGE_LIMIT: Record<OpenStage, number> = {
  received: 2,
  diagnosed: 3,
  awaiting_parts: 21,
  in_progress: 5,
  done: 3,
};

/** What a repair will be charged at: labour and parts, nothing under warranty. */
export function jobValue(job: ServiceJob, items: Item[]): number {
  if (job.underWarranty) return 0;
  return round2(job.laborCharge + job.parts.reduce((s, p) => s + partPrice(p.unitPrice, p.itemId, items) * p.qty, 0));
}

export interface StuckJob {
  job: ServiceJob;
  days: number;
  limit: number;
}

export interface TechnicianLoad {
  /** Null for repairs nobody has taken. */
  userId: ID | null;
  open: number;
  stuck: number;
  /** Delivered this month. */
  finished: number;
}

export function repairsNow(db: Database, arrivals: Record<string, string>, now: ISODate = today()) {
  const open = db.serviceJobs.filter((j) => j.status !== "delivered");

  const stages = OPEN_STAGES.map((status) => {
    const jobs = open.filter((j) => j.status === status);
    return { status, count: jobs.length, value: round2(jobs.reduce((s, j) => s + jobValue(j, db.items), 0)) };
  });

  const stuck: StuckJob[] = open
    .map((job) => ({
      job,
      // A job from before the log counts from the day it came in, as on the board.
      days: daysBetween((arrivals[job.id] ?? job.date).slice(0, 10), now),
      limit: STAGE_LIMIT[job.status as OpenStage],
    }))
    .filter((x) => x.days > x.limit)
    .sort((a, b) => b.days / b.limit - a.days / a.limit);

  const team = new Map<ID | null, TechnicianLoad>();
  const row = (userId: ID | null) => {
    const known = team.get(userId);
    if (known) return known;
    const fresh = { userId, open: 0, stuck: 0, finished: 0 };
    team.set(userId, fresh);
    return fresh;
  };
  for (const u of db.users) if (u.active && (u.role === "technician" || u.role === "service_lead")) row(u.id);
  for (const j of open) row(j.technicianId).open++;
  for (const { job } of stuck) row(job.technicianId).stuck++;
  for (const j of db.serviceJobs) {
    if (j.status === "delivered" && j.technicianId && isInMonth((j.closedAt ?? j.date).slice(0, 10), now)) {
      row(j.technicianId).finished++;
    }
  }

  return {
    open: open.length,
    stages,
    stuck,
    team: [...team.values()].sort((a, b) => b.open - a.open || b.finished - a.finished),
  };
}
