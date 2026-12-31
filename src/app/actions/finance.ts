"use server";

import { revalidatePath } from "next/cache";
import { create, remove, snapshot, transaction, update } from "@/lib/data/repository";
import type { Expense, Payment } from "@/lib/data/types";
import { round2, toBase } from "@/lib/money";
import { invoiceOutstanding } from "@/lib/queries";
import { guard } from "@/lib/auth/server";
import { expenseInput, paymentInput } from "@/lib/inputs";
import { parse } from "@/lib/validate";
import { attempt, fail, ok, type Result } from "./shared";
import { syncStatus } from "@/lib/invoice-status";

type PaymentInput = Omit<Payment, "id" | "createdAt" | "updatedAt">;
type ExpenseInput = Omit<Expense, "id" | "createdAt" | "updatedAt">;

function refresh() {
  for (const p of ["/", "/accounting", "/accounting/payments", "/accounting/expenses", "/accounting/debts", "/customers", "/suppliers", "/invoices", "/reports"]) {
    revalidatePath(p);
  }
}

async function savePaymentImpl(
  id: string | null,
  input: PaymentInput,
): Promise<Result<string>> {
  const gate = await guard("finance", "edit");
  if (!gate.ok) return gate;
  const parsed = parse(() => paymentInput(input));
  if (!parsed.ok) return parsed;
  const data = parsed.data;
  if (!data.partyId) return fail("msg.requiredField");
  if (data.amount <= 0) return fail("msg.requiredField");

  // Checked under the lock against what is paid so far: two people entering
  // the same payment cannot both fit in what is owed.
  const outcome = await transaction((db, h): Result<{ id: string; invoices: string[] }> => {
    const parties = data.partyType === "customer" ? db.customers : db.suppliers;
    if (!parties.some((p) => p.id === data.partyId)) return fail("msg.error", "unknown-reference");
    const old = id ? db.payments.find((p) => p.id === id) : undefined;
    if (id && !old) return fail("msg.error", "not-found");
    const amount = round2(data.amount);
    if (data.invoiceId) {
      const invoice = db.salesInvoices.find((i) => i.id === data.invoiceId);
      if (!invoice) return fail("msg.error", "unknown-reference");
      if (invoice.status === "draft" || invoice.status === "void") return fail("msg.error", "not-issued");
      if (data.partyType !== "customer" || invoice.customerId !== data.partyId) return fail("payment.wrongInvoice");
      // Not counting itself, when it is being edited.
      const others = db.payments.filter((p) => p.id !== id);
      if (data.direction === "in" && toBase(amount, data.fxRate) > invoiceOutstanding(invoice, others) + 0.01) {
        return fail("invoice.overpay");
      }
    }
    const ts = h.now();
    const moved = [...new Set([old?.invoiceId, data.invoiceId].filter((x): x is string => Boolean(x)))];
    if (old) {
      Object.assign(old, data, { amount, updatedAt: ts });
      return ok({ id: old.id, invoices: moved });
    }
    const row: Payment = { ...data, id: h.id(), amount, createdAt: ts, updatedAt: ts };
    db.payments.push(row);
    return ok({ id: row.id, invoices: moved });
  });
  if (!outcome.ok) return outcome;

  // Moving a payment from one invoice to another changes both.
  for (const invoiceId of outcome.data.invoices) await syncStatus(invoiceId);
  refresh();
  for (const invoiceId of outcome.data.invoices) revalidatePath(`/invoices/${invoiceId}`);
  return ok(outcome.data.id);
}

async function deletePaymentImpl(id: string): Promise<Result> {
  const gate = await guard("finance", "edit");
  if (!gate.ok) return gate;
  const row = (await snapshot()).payments.find((p) => p.id === id);
  if (!row) return fail("msg.error", "not-found");
  await remove("payments", id);
  if (row.invoiceId) {
    await syncStatus(row.invoiceId);
    revalidatePath(`/invoices/${row.invoiceId}`);
  }
  refresh();
  return ok(undefined);
}

async function saveExpenseImpl(
  id: string | null,
  input: ExpenseInput,
): Promise<Result<string>> {
  const gate = await guard("finance", "edit");
  if (!gate.ok) return gate;
  const parsed = parse(() => expenseInput(input));
  if (!parsed.ok) return parsed;
  const data = parsed.data;
  if (data.amount <= 0) return fail("msg.requiredField");
  if (!data.description.trim()) return fail("msg.requiredField");
  const db = await snapshot();
  if (id && !db.expenses.some((e) => e.id === id)) return fail("msg.error", "not-found");
  if (data.spentById && !db.users.some((u) => u.id === data.spentById)) return fail("msg.error", "unknown-reference");

  const clean = { ...data, amount: round2(data.amount) };
  const row = id ? await update("expenses", id, clean) : await create("expenses", clean);
  refresh();
  return ok(row.id);
}

async function deleteExpenseImpl(id: string): Promise<Result> {
  const gate = await guard("finance", "edit");
  if (!gate.ok) return gate;
  await remove("expenses", id);
  refresh();
  return ok(undefined);
}

/* ------------------------------------------------------------------ */
/* Public actions. Each runs its implementation inside `attempt`, so an   */
/* unexpected failure is returned as a Result rather than thrown.        */
/* ------------------------------------------------------------------ */

export async function savePayment(...args: Parameters<typeof savePaymentImpl>): ReturnType<typeof savePaymentImpl> {
  return attempt(() => savePaymentImpl(...args));
}

export async function deletePayment(...args: Parameters<typeof deletePaymentImpl>): ReturnType<typeof deletePaymentImpl> {
  return attempt(() => deletePaymentImpl(...args));
}

export async function saveExpense(...args: Parameters<typeof saveExpenseImpl>): ReturnType<typeof saveExpenseImpl> {
  return attempt(() => saveExpenseImpl(...args));
}

export async function deleteExpense(...args: Parameters<typeof deleteExpenseImpl>): ReturnType<typeof deleteExpenseImpl> {
  return attempt(() => deleteExpenseImpl(...args));
}
