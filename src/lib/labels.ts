import { compareNames } from "@/lib/sort";
/**
 * Status/enum presentation, shared so a status never looks different on two
 * pages. Keys map into the dictionary; tones map into the Badge palette.
 */

import type { MessageKey } from "./i18n";
import type { QuoteState } from "./quotes";
import type { Tone } from "@/components/ui/primitives";
import type {
  ExpenseCategory,
  InvoiceStatus,
  Item,
  MoveType,
  PurchaseStatus,
  ServiceStatus,
  Warehouse,
  Category,
} from "./data/types";

export const INVOICE_TONE: Record<InvoiceStatus, Tone> = {
  draft: "muted",
  issued: "accent",
  partial: "progress",
  paid: "success",
  void: "muted",
};

export const QUOTE_TONE: Record<QuoteState, Tone> = {
  draft: "muted",
  sent: "accent",
  expired: "warn",
  accepted: "success",
  declined: "muted",
};

export const PURCHASE_TONE: Record<PurchaseStatus, Tone> = {
  draft: "muted",
  ordered: "accent",
  partial: "warn",
  received: "success",
  cancelled: "muted",
};

export const SERVICE_TONE: Record<ServiceStatus, Tone> = {
  received: "neutral",
  diagnosed: "accent",
  awaiting_parts: "warn",
  in_progress: "progress",
  done: "success",
  delivered: "muted",
};

export const MOVE_TONE: Record<MoveType, Tone> = {
  opening: "muted",
  purchase: "success",
  sale: "accent",
  service: "accent",
  transfer: "muted",
  adjustment: "warn",
  return: "neutral",
};

export const INVOICE_STATUSES: InvoiceStatus[] = ["draft", "issued", "partial", "paid", "void"];
export const PURCHASE_STATUSES: PurchaseStatus[] = [
  "draft",
  "ordered",
  "partial",
  "received",
  "cancelled",
];
export const SERVICE_STATUSES: ServiceStatus[] = [
  "received",
  "diagnosed",
  "awaiting_parts",
  "in_progress",
  "done",
  "delivered",
];
export const MOVE_TYPES: MoveType[] = [
  "opening",
  "purchase",
  "sale",
  "service",
  "transfer",
  "adjustment",
  "return",
];
export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "rent",
  "salaries",
  "utilities",
  "shipping",
  "transport",
  "marketing",
  "maintenance",
  "other",
];
export const UNITS: Item["unit"][] = ["piece", "box", "set", "meter", "kg", "liter"];
export const PARTY_KINDS = ["clinic", "hospital", "lab", "dealer", "other"] as const;
export const ROLES = ["owner", "accountant", "sales", "technician", "service_lead", "viewer"] as const;
export const PAYMENT_METHODS = ["cash", "bank", "cheque", "card"] as const;

export function invoiceKey(s: InvoiceStatus): MessageKey {
  return `status.${s}` as MessageKey;
}
export function quoteKey(s: QuoteState): MessageKey {
  return `quote.s.${s}`;
}
export function purchaseKey(s: PurchaseStatus): MessageKey {
  // "partial" on an invoice means partly paid; on a purchase order, partly received.
  return (s === "partial" ? "status.partialReceived" : `status.${s}`) as MessageKey;
}
export function serviceKey(s: ServiceStatus): MessageKey {
  return `service.${s}` as MessageKey;
}
export function moveKey(s: MoveType): MessageKey {
  return `move.${s}` as MessageKey;
}

/**
 * Localised display name. Records carry an Arabic and a Turkish name. English
 * readers get the Turkish one, which is in letters they can read; both fall
 * back to Arabic when it has not been entered yet.
 */
export function localName(
  record: { nameAr: string; nameTr?: string } | undefined,
  locale: string,
): string {
  if (!record) return "—";
  return locale !== "ar" && record.nameTr ? record.nameTr : record.nameAr;
}

export function itemName(item: Item | undefined, locale: string): string {
  return localName(item, locale);
}

export function warehouseName(w: Warehouse | undefined, locale: string): string {
  return localName(w, locale);
}

/** "Parent › Child" for a category, so nested names are unambiguous in a flat list. */
/** The order of the categories page: saved order, then name, children under their parent. */
export function categoryTree(all: Category[]): { category: Category; depth: number }[] {
  const out: { category: Category; depth: number }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    all
      .filter((c) => c.parentId === parentId)
      .sort((a, b) => a.sortOrder - b.sortOrder || compareNames(a.nameAr, b.nameAr, "ar"))
      .forEach((category) => {
        out.push({ category, depth });
        walk(category.id, depth + 1);
      });
  };
  walk(null, 0);
  return out;
}

export function categoryPath(
  category: Category | undefined,
  all: Category[],
  locale: string,
): string {
  if (!category) return "—";
  const parent = category.parentId ? all.find((c) => c.id === category.parentId) : undefined;
  return parent ? `${localName(parent, locale)} › ${localName(category, locale)}` : localName(category, locale);
}
