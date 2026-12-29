/**
 * The accountant's dashboard in numbers: who must pay, and is everything
 * recorded. Pure, like `manager.ts`.
 */

import type { Database, ExpenseCategory, ISODate, PaymentMethod, SalesInvoice, ServiceJob } from "./data/types";
import { daysBetween, today } from "./dates";
import { jobValue } from "./manager";
import { round2 } from "./money";
import { expenseBase, invoiceOutstanding, paymentBase } from "./queries";

export const METHODS: PaymentMethod[] = ["cash", "bank", "cheque", "card"];

export interface CashMove {
  in: number;
  out: number;
  net: number;
  /** Only the ways money moved in the period. */
  methods: { method: PaymentMethod; in: number; out: number }[];
}

/**
 * Money that came in and went out, expenses included. It is the movement, not
 * the balance: what was in the cash box to begin with is not recorded.
 */
export function cashMove(db: Database, from: ISODate, to: ISODate = today()): CashMove {
  const sums = new Map(METHODS.map((m) => [m, { in: 0, out: 0 }]));
  const add = (method: PaymentMethod, side: "in" | "out", amount: number) => {
    sums.get(method)![side] += amount;
  };
  for (const p of db.payments) if (p.date >= from && p.date <= to) add(p.method, p.direction, paymentBase(p));
  for (const e of db.expenses) if (e.date >= from && e.date <= to) add(e.method, "out", expenseBase(e));

  const methods = METHODS.map((method) => {
    const s = sums.get(method)!;
    return { method, in: round2(s.in), out: round2(s.out) };
  }).filter((m) => m.in > 0 || m.out > 0);
  const total = (side: "in" | "out") => round2(methods.reduce((s, m) => s + m[side], 0));
  return { in: total("in"), out: total("out"), net: round2(total("in") - total("out")), methods };
}

export interface UnpaidInvoice {
  invoice: SalesInvoice;
  amount: number;
  /** Days past the due date; negative when it is still to come. */
  late: number;
}

/** Every invoice still owed, the longest overdue first. */
export function unpaidInvoices(db: Database, now: ISODate = today()): UnpaidInvoice[] {
  return db.salesInvoices
    .map((invoice) => ({
      invoice,
      amount: invoiceOutstanding(invoice, db.payments),
      late: daysBetween(invoice.dueDate, now),
    }))
    .filter((r) => r.amount > 0.005)
    .sort((a, b) => b.late - a.late || b.amount - a.amount);
}

/**
 * Repairs finished but never invoiced: money nobody will ask for. Work under
 * warranty is free, so it is not one of them. A value of 0 means no price was
 * written on the card, which needs looking at just as much.
 */
export function forgottenRepairs(db: Database): { job: ServiceJob; value: number }[] {
  return db.serviceJobs
    .filter((j) => (j.status === "done" || j.status === "delivered") && !j.invoiceId && !j.underWarranty)
    .map((job) => ({ job, value: jobValue(job, db.items) }))
    .sort((a, b) => a.job.date.localeCompare(b.job.date));
}

export function expensesByType(db: Database, from: ISODate, to: ISODate = today()) {
  const sums = new Map<ExpenseCategory, number>();
  for (const e of db.expenses) {
    if (e.date >= from && e.date <= to) sums.set(e.category, (sums.get(e.category) ?? 0) + expenseBase(e));
  }
  return [...sums]
    .map(([category, value]) => ({ category, value: round2(value) }))
    .filter((r) => r.value > 0)
    .sort((a, b) => b.value - a.value);
}
