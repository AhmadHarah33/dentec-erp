/**
 * What goods cost Dentec, in the main currency. Pure.
 *
 * Every move out of stock keeps the item's cost on that day, so a past month
 * never changes when a price does. A cost entered by hand or averaged later
 * only counts from then on.
 */

import type { Database, DocumentLine, ID, ISODate, Item, StockMove } from "./data/types";
import { round2 } from "./money";

type CostSource = Pick<Database, "items" | "stockMoves">;

/**
 * The cost of an invoice line as it was on the day of the sale. Where none was
 * known that day, today's cost of the item is the best there is.
 */
export function lineCosts(db: CostSource): (invoiceId: ID, line: Pick<DocumentLine, "itemId" | "qty">) => number {
  const now = new Map(db.items.map((i) => [i.id, i.cost]));
  const then = new Map<string, number>();
  for (const m of db.stockMoves) {
    if (m.type === "sale" && m.refId && m.unitCost > 0) then.set(`${m.refId}|${m.itemId}`, m.unitCost);
  }
  return (invoiceId, line) =>
    line.itemId ? (then.get(`${invoiceId}|${line.itemId}`) ?? now.get(line.itemId) ?? 0) * line.qty : 0;
}

export interface RepairPartCost {
  jobId: ID;
  /** The day the part was fitted. */
  date: ISODate;
  cost: number;
}

/**
 * Parts fitted in repairs, billed or not: a free part under warranty cost
 * money too. An invoice names such a part without its item, so these are
 * never counted by `lineCosts` as well.
 */
export function repairPartCosts(db: CostSource): RepairPartCost[] {
  const now = new Map(db.items.map((i) => [i.id, i.cost]));
  return db.stockMoves
    .filter((m): m is StockMove & { refId: ID } => m.type === "service" && m.refId !== null)
    .map((m) => ({ jobId: m.refId, date: m.date, cost: -m.qtyDelta * (m.unitCost || now.get(m.itemId) || 0) }));
}

/**
 * An item's cost once a delivery is on the shelf: the average of what was
 * there and what came. A delivery without a price says nothing about cost.
 */
export function averageCost(item: Pick<Item, "cost">, onShelf: number, qty: number, paid: number): number {
  if (!(paid > 0)) return item.cost;
  if (onShelf <= 0 || !(item.cost > 0)) return round2(paid);
  return round2((onShelf * item.cost + qty * paid) / (onShelf + qty));
}
