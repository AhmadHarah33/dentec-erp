import type { DocumentLine, ID, Item, ServiceJob, ServicePart, StockMove } from "./data/types";
import { onHand, type StockIndex } from "./stock";

/** One part a job needs and the workshop cannot supply yet. */
export interface Shortage {
  itemId: string;
  /** How many the job still needs — consumed parts are already out of stock. */
  needed: number;
  onHand: number;
  /** How many are missing. Always positive; a satisfied part is not returned. */
  short: number;
}

/**
 * What a job is waiting for.
 *
 * Only parts not yet consumed count: a consumed part has already left the
 * ledger, so counting it again would report a shortage that does not exist.
 * Quantities are summed per item first, because two lines of the same part
 * compete for the same stock.
 */
export function jobShortages(job: ServiceJob, index: StockIndex): Shortage[] {
  const needed = new Map<string, number>();
  for (const part of job.parts) {
    if (part.consumed) continue;
    needed.set(part.itemId, (needed.get(part.itemId) ?? 0) + part.qty);
  }

  const out: Shortage[] = [];
  for (const [itemId, qty] of needed) {
    const have = onHand(index, itemId);
    if (have >= qty) continue;
    out.push({ itemId, needed: qty, onHand: have, short: qty - have });
  }
  return out;
}

/** True when the job has something worth putting on an invoice. */
export function jobIsBillable(job: ServiceJob, items: Item[]): boolean {
  if (job.underWarranty) return false;
  if (job.laborCharge > 0) return true;
  return job.parts.some((p) => partPrice(p.unitPrice, p.itemId, items) > 0);
}

/** A part's price, falling back to the item's list price when the line carries none. */
export function partPrice(unitPrice: number, itemId: string, items: Item[]): number {
  if (unitPrice > 0) return unitPrice;
  return items.find((i) => i.id === itemId)?.price ?? 0;
}

/* ------------------------------------------------------------------ */
/* A part leaves stock once: through the job or through its invoice     */
/* ------------------------------------------------------------------ */

/**
 * The job has taken these parts from stock, so its draft invoice must not take
 * them again: their lines keep the text and the price and lose the item. A line
 * for more than was fitted is split, and only the rest still leaves stock.
 */
export function fittedOnInvoice(lines: DocumentLine[], fitted: ServicePart[], newId: () => ID): DocumentLine[] {
  const left = totals(fitted, (p) => p.itemId);
  return lines.flatMap((line) => {
    const taken = Math.min(line.qty, line.itemId ? (left.get(line.itemId) ?? 0) : 0);
    if (!line.itemId || taken <= 0) return [line];
    left.set(line.itemId, left.get(line.itemId)! - taken);
    const fittedLine = { ...line, itemId: null, qty: taken };
    return taken === line.qty ? [fittedLine] : [fittedLine, { ...line, id: newId(), qty: line.qty - taken }];
  });
}

/** The invoice took these lines from stock, so the job no longer has to. */
export function soldFromJob(parts: ServicePart[], lines: DocumentLine[], newId: () => ID): ServicePart[] {
  const left = totals(lines, (l) => l.itemId);
  return parts.flatMap((part) => {
    const sold = part.consumed ? 0 : Math.min(part.qty, left.get(part.itemId) ?? 0);
    if (sold <= 0) return [part];
    left.set(part.itemId, left.get(part.itemId)! - sold);
    const gone = { ...part, qty: sold, consumed: true };
    return sold === part.qty ? [gone] : [gone, { ...part, id: newId(), qty: part.qty - sold }];
  });
}

/** Its invoice was cancelled: only what the job itself took is still out of stock. */
export function stillFitted(job: ServiceJob, moves: StockMove[]): ServicePart[] {
  const key = (x: { itemId: ID; warehouseId: ID }) => `${x.itemId}|${x.warehouseId}`;
  const out = new Map<string, number>();
  for (const m of moves) {
    if (m.type === "service" && m.refId === job.id) out.set(key(m), (out.get(key(m)) ?? 0) - m.qtyDelta);
  }
  return job.parts.map((part) => {
    if (!part.consumed) return part;
    const left = out.get(key(part)) ?? 0;
    if (left < part.qty) return { ...part, consumed: false };
    out.set(key(part), left - part.qty);
    return part;
  });
}

function totals<T extends { qty: number }>(rows: T[], itemOf: (row: T) => ID | null): Map<ID, number> {
  const out = new Map<ID, number>();
  for (const row of rows) {
    const item = itemOf(row);
    if (item) out.set(item, (out.get(item) ?? 0) + row.qty);
  }
  return out;
}
