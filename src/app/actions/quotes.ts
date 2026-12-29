"use server";

import { revalidatePath } from "next/cache";
import { transaction } from "@/lib/data/repository";
import type { Quote, SalesInvoice } from "@/lib/data/types";
import { addDays, today } from "@/lib/dates";
import { guard } from "@/lib/auth/server";
import { documentRefsExist, quoteInput } from "@/lib/inputs";
import { rateFor } from "@/lib/money";
import { isOpen } from "@/lib/quotes";
import { oneOf, parse } from "@/lib/validate";
import { opensDocument } from "@/lib/permissions";
import { attempt, checkLines, fail, nextNumber, ok, sellerOf, whoIs, type Result } from "./shared";

type QuoteInput = Omit<Quote, "id" | "createdAt" | "updatedAt" | "number" | "status" | "invoiceId">;

const PREFIX = "QT";

function refresh(id?: string) {
  for (const p of ["/", "/quotes"]) revalidatePath(p);
  if (id) revalidatePath(`/quotes/${id}`);
}

async function saveQuoteImpl(id: string | null, input: QuoteInput): Promise<Result<string>> {
  const gate = await guard("invoices", "draft");
  if (!gate.ok) return gate;
  const parsed = parse(() => quoteInput(input));
  if (!parsed.ok) return parsed;
  const data = parsed.data;
  const valid = checkLines(data.lines);
  if (!valid.ok) return valid;
  if (!data.customerId) return fail("msg.requiredField");
  if (data.validUntil < data.date) return fail("quote.endsBeforeStart");

  const outcome = await transaction((db, h): Result<string> => {
    if (!documentRefsExist(db, data, db.customers, data.customerId)) return fail("msg.error", "unknown-reference");
    const ts = h.now();

    if (id) {
      const row = db.quotes.find((q) => q.id === id);
      if (!row || !opensDocument(whoIs(gate.member), row)) return fail("msg.error", "not-found");
      if (!isOpen(row)) return fail("quote.closed");
      // The customer holds the old version, so a changed quote must be sent again.
      Object.assign(row, data, { sellerId: sellerOf(db, gate.member, data.sellerId, row), status: "draft", updatedAt: ts });
      return ok(row.id);
    }

    const row: Quote = {
      ...data,
      id: h.id(),
      number: nextNumber(
        db.quotes.map((q) => q.number),
        PREFIX,
      ),
      status: "draft",
      invoiceId: null,
      sellerId: sellerOf(db, gate.member, data.sellerId),
      createdAt: ts,
      updatedAt: ts,
    };
    db.quotes.push(row);
    return ok(row.id);
  });

  if (outcome.ok) refresh(outcome.data);
  return outcome;
}

/** Sent, declined, or open again. "Accepted" is reached only by making the invoice. */
async function setQuoteStatusImpl(id: string, status: "draft" | "sent" | "declined"): Promise<Result> {
  const gate = await guard("invoices", "draft");
  if (!gate.ok) return gate;
  const parsed = parse(() => oneOf(status, "status", ["draft", "sent", "declined"] as const));
  if (!parsed.ok) return parsed;

  const outcome = await transaction((db, h): Result => {
    const row = db.quotes.find((q) => q.id === id);
    if (!row || !opensDocument(whoIs(gate.member), row)) return fail("msg.error", "not-found");
    if (row.status === "accepted") return fail("quote.closed");
    row.status = parsed.data;
    row.updatedAt = h.now();
    return ok(undefined);
  });
  if (outcome.ok) refresh(id);
  return outcome;
}

/**
 * The customer said yes: make a draft invoice with the same lines and prices.
 * It is a draft on purpose: stock and debt move only when someone issues it.
 * Checked inside the transaction, so two presses make one invoice.
 */
async function invoiceQuoteImpl(id: string): Promise<Result<string>> {
  const gate = await guard("invoices", "draft");
  if (!gate.ok) return gate;

  const outcome = await transaction((db, h): Result<string> => {
    const quote = db.quotes.find((q) => q.id === id);
    if (!quote || !opensDocument(whoIs(gate.member), quote)) return fail("msg.error", "not-found");
    if (!isOpen(quote)) return fail("quote.closed");

    const ts = h.now();
    const date = today();
    const known =
      quote.currency === db.settings.baseCurrency || db.settings.currencies.some((c) => c.code === quote.currency);
    const invoice: SalesInvoice = {
      id: h.id(),
      number: nextNumber(
        db.salesInvoices.map((i) => i.number),
        db.settings.invoicePrefix,
      ),
      date,
      dueDate: addDays(date, 30),
      customerId: quote.customerId,
      warehouseId: quote.warehouseId,
      currency: quote.currency,
      // The price promised stays; what it is worth in the books is today's rate.
      fxRate: known ? rateFor(db.settings, quote.currency) : quote.fxRate,
      status: "draft",
      discountKind: quote.discountKind,
      discountValue: quote.discountValue,
      lines: quote.lines.map((l) => ({ ...l, id: h.id() })),
      notes: quote.notes,
      issuedAt: null,
      sellerId: quote.sellerId ?? sellerOf(db, gate.member, undefined),
      createdAt: ts,
      updatedAt: ts,
    };
    db.salesInvoices.push(invoice);
    quote.status = "accepted";
    quote.invoiceId = invoice.id;
    quote.updatedAt = ts;
    return ok(invoice.id);
  });

  if (outcome.ok) {
    refresh(id);
    revalidatePath("/invoices");
  }
  return outcome;
}

async function deleteQuoteImpl(id: string): Promise<Result> {
  const gate = await guard("invoices", "draft");
  if (!gate.ok) return gate;

  const outcome = await transaction((db): Result => {
    const index = db.quotes.findIndex((q) => q.id === id);
    if (index === -1 || !opensDocument(whoIs(gate.member), db.quotes[index])) return fail("msg.error", "not-found");
    if (db.quotes[index].status === "accepted") return fail("quote.closed");
    db.quotes.splice(index, 1);
    return ok(undefined);
  });
  if (outcome.ok) refresh();
  return outcome;
}

export async function saveQuote(...args: Parameters<typeof saveQuoteImpl>): ReturnType<typeof saveQuoteImpl> {
  return attempt(() => saveQuoteImpl(...args));
}

export async function setQuoteStatus(
  ...args: Parameters<typeof setQuoteStatusImpl>
): ReturnType<typeof setQuoteStatusImpl> {
  return attempt(() => setQuoteStatusImpl(...args));
}

export async function invoiceQuote(...args: Parameters<typeof invoiceQuoteImpl>): ReturnType<typeof invoiceQuoteImpl> {
  return attempt(() => invoiceQuoteImpl(...args));
}

export async function deleteQuote(...args: Parameters<typeof deleteQuoteImpl>): ReturnType<typeof deleteQuoteImpl> {
  return attempt(() => deleteQuoteImpl(...args));
}
