/**
 * Shape and defaults for the sales/purchase document editor.
 *
 * Deliberately NOT in the editor component: that file is "use client", and a
 * server page cannot call a function defined in a client module. Keeping the
 * defaults here lets the page build the initial document and pass it down.
 */

import type { CurrencyCode, DiscountKind, DocumentLine, ID, Settings, User } from "./data/types";
import { addDays, today } from "./dates";
import { QUOTE_DAYS } from "./quotes";

export interface EditorDoc {
  partyId: string;
  warehouseId: string;
  date: string;
  /** dueDate for an invoice, expectedDate for a purchase order, validUntil for a quote. */
  secondDate: string;
  currency: CurrencyCode;
  fxRate: number;
  discountKind: DiscountKind;
  discountValue: number;
  lines: DocumentLine[];
  notes: string;
  /** Who sold it. Sent only where the person may choose it. */
  sellerId?: ID | null;
}

/** The people a sale can be credited to: everyone who works here, viewers aside. */
export function sellerChoices(users: User[]): { id: ID; name: string }[] {
  return users.filter((u) => u.active && u.role !== "viewer").map((u) => ({ id: u.id, name: u.name }));
}

export function blankDoc(
  kind: "sales" | "purchase" | "quote",
  settings: Settings,
  defaultWarehouseId: string,
  partyId = "",
  sellerId: ID | null = null,
): EditorDoc {
  return {
    partyId,
    warehouseId: defaultWarehouseId,
    date: today(),
    // Sales default to net-30; purchases to a three-week lead time.
    secondDate: addDays(today(), kind === "sales" ? 30 : kind === "quote" ? QUOTE_DAYS : 21),
    currency: settings.baseCurrency,
    fxRate: 1,
    discountKind: "percent",
    discountValue: 0,
    lines: [],
    notes: "",
    sellerId,
  };
}
