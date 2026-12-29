/** The audit log in words: what a row is about, where it opens, and what changed, with names instead of ids. */

import "server-only";
import type { AuditRow } from "./audit";
import type { CurrencyCode, Database } from "./data/types";
import { formatDate, formatDateTime } from "./dates";
import type { Locale, MessageKey } from "./i18n";
import { localName, purchaseKey, quoteKey, serviceKey } from "./labels";
import { formatMoney, formatNumber } from "./money";

export type Translate = (key: MessageKey, vars?: Record<string, string | number>) => string;

export interface AuditLine {
  id: number;
  at: string;
  who: string;
  action: AuditRow["action"];
  kind: string;
  title: string;
  href: string | null;
  changes: { field: string; from: string; to: string }[];
}

/** Where a record of each kind is opened. */
const PLACE: Record<string, (id: string) => string> = {
  settings: () => "/settings",
  users: () => "/settings/users",
  categories: () => "/categories",
  items: () => "/products",
  warehouses: () => "/settings/warehouses",
  customers: (id) => `/customers/${id}`,
  suppliers: (id) => `/suppliers/${id}`,
  quotes: (id) => `/quotes/${id}`,
  purchaseOrders: (id) => `/purchases/${id}`,
  salesInvoices: (id) => `/invoices/${id}`,
  payments: () => "/accounting/payments",
  expenses: () => "/accounting/expenses",
  cashEntries: () => "/accounting",
  serviceJobs: (id) => `/service/${id}`,
};

/** The record's page, or null once it is gone. */
export function placeOf(r: AuditRow, db: Database): string | null {
  const list = (db as unknown as Record<string, unknown>)[r.collection];
  const there = !Array.isArray(list) || list.some((x: { id: string }) => x.id === r.recordId);
  return there ? (PLACE[r.collection]?.(r.recordId) ?? null) : null;
}

/** What a person calls the record. A payment has no name: it goes by who paid. */
export function titleOf(r: AuditRow, db: Database, locale: string, t: Translate): string {
  if (r.collection === "settings") return "";
  const values = { ...find(db, r.collection, r.recordId), ...r.before, ...r.after } as Record<string, unknown>;
  if (r.collection === "payments") return nameOf(db, String(values.partyId ?? ""), locale);
  if (r.collection === "expenses") {
    return (values.description as string) || (values.category ? t(`expense.${values.category}` as MessageKey) : "");
  }
  if (r.collection === "cashEntries") return values.kind ? t(`cash.k.${values.kind}` as MessageKey) : "";
  return r.label === r.recordId ? "" : r.label;
}

export function tell(r: AuditRow, db: Database, locale: Locale, t: Translate): AuditLine {
  return {
    id: r.id,
    at: r.at,
    who: r.actorName || t("audit.system"),
    action: r.action,
    kind: t(`audit.c.${r.collection}` as MessageKey),
    title: titleOf(r, db, locale, t),
    href: placeOf(r, db),
    changes: r.action === "update" ? changesOf(r, db, locale, t) : [],
  };
}

/** Links and bookkeeping that say nothing to a reader. */
const SILENT = new Set(["id", "unitId", "serviceJobId", "quoteId"]);
/** Lists: that they changed is worth a line, their contents are not. */
const WHOLE = new Set(["lines", "parts", "currencies", "jobCard", "custom", "accent", "serials", "dispatch", "fitsItemIds"]);

function changesOf(r: AuditRow, db: Database, locale: Locale, t: Translate): AuditLine["changes"] {
  const out: AuditLine["changes"] = [];
  const currency = ((r.after?.currency ?? find(db, r.collection, r.recordId)?.currency) as CurrencyCode) ?? db.settings.baseCurrency;
  for (const key of Object.keys(r.after ?? {})) {
    if (SILENT.has(key)) continue;
    const field = fieldName(key, t);
    if (!field) continue;
    if (WHOLE.has(key)) {
      out.push({ field, from: "", to: "" });
      continue;
    }
    const say = (v: unknown) => value(r.collection, key, v, currency, db, locale, t);
    out.push({ field, from: say(r.before?.[key]), to: say(r.after?.[key]) });
  }
  return out;
}

function fieldName(key: string, t: Translate): string | null {
  for (const k of [`audit.field.${key}`, `label.${key}`]) {
    const text = t(k as MessageKey);
    if (text !== k) return text;
  }
  return null;
}

const MONEY = new Set(["amount", "price", "cost", "creditLimit", "laborCost", "discountValue"]);

function value(
  collection: string,
  key: string,
  v: unknown,
  currency: CurrencyCode,
  db: Database,
  locale: Locale,
  t: Translate,
): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "boolean") return t(v ? "audit.yes" : "audit.no");
  if (typeof v === "number") {
    if (!MONEY.has(key)) return formatNumber(v, locale);
    return formatMoney(v, collection === "items" ? db.settings.baseCurrency : currency, locale);
  }
  if (typeof v !== "string") return "…";
  const word = wordKey(collection, key, v);
  if (word) {
    const text = t(word);
    if (text !== word) return text;
  }
  if (/Id$/.test(key)) return nameOf(db, v, locale) || "—";
  if (/^\d{4}-\d\d-\d\d$/.test(v)) return formatDate(v, locale);
  if (/^\d{4}-\d\d-\d\dT/.test(v)) return formatDateTime(v, locale);
  return v.length > 80 ? v.slice(0, 79) + "…" : v;
}

function wordKey(collection: string, key: string, v: string): MessageKey | null {
  if (key === "status") {
    if (collection === "serviceJobs") return serviceKey(v as never);
    if (collection === "quotes") return quoteKey(v as never);
    if (collection === "purchaseOrders") return purchaseKey(v as never);
    return `status.${v}` as MessageKey;
  }
  const prefix: Record<string, string> = {
    category: "expense",
    method: "method",
    currency: "cur",
    baseCurrency: "cur",
    role: "role",
    unit: "unit",
    itemType: "scope",
    appliesTo: "scope",
    billingRegion: "billing.region",
    documentType: "doc.type",
    kind: collection === "cashEntries" ? "cash.k" : "kind",
  };
  return prefix[key] ? (`${prefix[key]}.${v}` as MessageKey) : null;
}

function find(db: Database, collection: string, id: string): Record<string, unknown> | undefined {
  const list = (db as unknown as Record<string, unknown>)[collection];
  return Array.isArray(list) ? list.find((x) => x.id === id) : undefined;
}

export function nameOf(db: Database, id: string, locale: string): string {
  for (const c of [db.customers, db.suppliers, db.users]) {
    const x = c.find((r) => r.id === id);
    if (x) return x.name;
  }
  for (const c of [db.items, db.warehouses, db.categories]) {
    const x = c.find((r) => r.id === id);
    if (x) return localName(x, locale);
  }
  for (const c of [db.salesInvoices, db.quotes, db.purchaseOrders, db.serviceJobs]) {
    const x = c.find((r) => r.id === id);
    if (x) return x.number;
  }
  return "";
}
