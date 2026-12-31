/** What the payment and expense windows need to know, gathered on the server. */

import type { CurrencyCode, Database, ID, Role } from "./data/types";
import { can } from "./permissions";
import { invoiceOutstanding, isLive, supplierBalance, customerBalance } from "./queries";

export interface PartyChoice {
  id: ID;
  name: string;
  /** What is owed between us, in the main currency: they to us, or we to them. */
  balance: number;
}

export interface OpenInvoice {
  id: ID;
  number: string;
  customerId: ID;
  dueDate: string;
  currency: CurrencyCode;
  fxRate: number;
  /** Still owed, in the main currency. */
  owed: number;
}

export interface MoneyForms {
  customers: PartyChoice[];
  suppliers: PartyChoice[];
  invoices: OpenInvoice[];
  people: { id: ID; name: string }[];
  base: CurrencyCode;
  currencies: { code: CurrencyCode; rate: number }[];
}

export function moneyForms(db: Database): MoneyForms {
  return {
    customers: db.customers
      .map((c) => ({ id: c.id, name: c.name, balance: customerBalance(c.id, db.salesInvoices, db.payments) }))
      .sort((a, b) => a.name.localeCompare(b.name, "ar")),
    suppliers: db.suppliers
      .map((s) => ({ id: s.id, name: s.name, balance: supplierBalance(s.id, db.purchaseOrders, db.payments) }))
      .sort((a, b) => a.name.localeCompare(b.name, "ar")),
    // Paid ones too: a payment on one can still be opened and corrected.
    invoices: db.salesInvoices
      .filter(isLive)
      .map((i) => ({
        id: i.id,
        number: i.number,
        customerId: i.customerId,
        dueDate: i.dueDate,
        currency: i.currency,
        fxRate: i.fxRate,
        owed: invoiceOutstanding(i, db.payments),
      }))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    people: db.users.filter((u) => u.active && u.role !== "viewer").map((u) => ({ id: u.id, name: u.name })),
    base: db.settings.baseCurrency,
    currencies: currenciesOf(db),
  };
}

/** The main currency first, then the others the company uses. */
export function currenciesOf(db: Database): { code: CurrencyCode; rate: number }[] {
  const base = db.settings.baseCurrency;
  return [{ code: base, rate: 1 }, ...db.settings.currencies.filter((c) => c.code !== base)];
}

/**
 * For taking a payment on given invoices: those invoices and the currencies, and
 * nothing about anyone else, because people who may not see debts open it too.
 */
export function paymentForms(db: Database, role: Role, invoiceIds: ID[]): MoneyForms {
  if (!can(role, "finance", "edit")) return noForms(db);
  const all = moneyForms(db);
  const wanted = new Set(invoiceIds);
  return { ...all, customers: [], suppliers: [], people: [], invoices: all.invoices.filter((i) => wanted.has(i.id)) };
}

/** For taking money from one customer, by the same rule. */
export function customerForms(db: Database, role: Role, customerId: ID): MoneyForms {
  if (!can(role, "finance", "edit")) return noForms(db);
  const all = moneyForms(db);
  return {
    ...all,
    suppliers: [],
    people: [],
    customers: all.customers.filter((c) => c.id === customerId),
    invoices: all.invoices.filter((i) => i.customerId === customerId),
  };
}

/** For paying one supplier, by the same rule. */
export function supplierForms(db: Database, role: Role, supplierId: ID): MoneyForms {
  if (!can(role, "finance", "edit")) return noForms(db);
  const all = moneyForms(db);
  return { ...all, customers: [], people: [], invoices: [], suppliers: all.suppliers.filter((s) => s.id === supplierId) };
}

function noForms(db: Database): MoneyForms {
  return { customers: [], suppliers: [], invoices: [], people: [], base: db.settings.baseCurrency, currencies: [] };
}

/** Currencies some box or record is in: these cannot be taken off the list. */
export function usedCurrencies(db: Database): CurrencyCode[] {
  return [
    ...new Set([
      ...db.salesInvoices.map((i) => i.currency),
      ...db.quotes.map((q) => q.currency),
      ...db.purchaseOrders.map((o) => o.currency),
      ...db.payments.map((p) => p.currency),
      ...db.expenses.map((e) => e.currency),
      ...db.cashEntries.map((c) => c.currency),
    ]),
  ];
}
