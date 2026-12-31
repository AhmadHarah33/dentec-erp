/**
 * The technician's home page: what is next, and do I have the part. Pure, and
 * free of prices: a technician may not see what anything costs.
 */

import type { Database, ID, ISODate, ServiceJob, ServiceStatus } from "./data/types";
import { jobShortages } from "./service";
import { buildStockIndex } from "./stock";

export interface JobPart {
  itemId: ID;
  qty: number;
  /** `used` has left the stock; `short` is what the store cannot supply. */
  state: "used" | "ready" | "short";
}

export interface TechJob {
  job: ServiceJob;
  parts: JobPart[];
  /** Cannot go on until a part arrives. */
  blocked: boolean;
  mine: boolean;
}

export interface PartOnTheWay {
  itemId: ID;
  qty: number;
  /** Null when it is missing and nobody has ordered it. */
  expected: ISODate | null;
  /** My repairs that need it. */
  jobs: ServiceJob[];
}

/** The stage after this one. Waiting for parts is skipped when none is missing. */
export function nextStage(status: ServiceStatus, blocked: boolean): ServiceStatus | null {
  switch (status) {
    case "received":
      return "diagnosed";
    case "diagnosed":
      return blocked ? "awaiting_parts" : "in_progress";
    case "awaiting_parts":
      return "in_progress";
    case "in_progress":
      return "done";
    case "done":
      return "delivered";
    default:
      return null;
  }
}

export function technicianDay(db: Database, userId: ID, arrivals: Record<string, string>) {
  const index = buildStockIndex(db.stockMoves);
  const describe = (job: ServiceJob): TechJob => {
    const short = new Set(jobShortages(job, index).map((s) => s.itemId));
    return {
      job,
      mine: job.technicianId === userId,
      blocked: short.size > 0,
      parts: job.parts.map((p) => ({
        itemId: p.itemId,
        qty: p.qty,
        state: p.consumed ? "used" : short.has(p.itemId) ? "short" : "ready",
      })),
    };
  };

  const mine = db.serviceJobs.filter((j) => j.technicianId === userId && j.status !== "delivered");
  const ready = mine.filter((j) => j.status === "done");
  const free = db.serviceJobs.filter((j) => !j.technicianId && j.status !== "delivered" && j.status !== "done");

  /** Started work, then what can be started, then what waits for a part; mine before nobody's. */
  const rank = (x: TechJob) => (x.mine ? 0 : 10) + (x.job.status === "in_progress" ? 0 : x.blocked ? 2 : 1);
  const work = [...mine.filter((j) => j.status !== "done"), ...free]
    .map(describe)
    .sort((a, b) => rank(a) - rank(b) || a.job.date.localeCompare(b.job.date));

  // In hand is the one started last: taking back a wrong tap brings it back here.
  // With none started, the first that can be.
  const started = (x: TechJob) => arrivals[x.job.id] ?? x.job.date;
  const inHand = work
    .filter((x) => x.mine && x.job.status === "in_progress")
    .sort((a, b) => started(b).localeCompare(started(a)))[0];
  const current = inHand ?? work.find((x) => x.mine && !x.blocked) ?? null;

  /* ---- Parts ------------------------------------------------------- */

  const needing = new Map<ID, ServiceJob[]>();
  const missing = new Map<ID, number>();
  for (const x of work) {
    if (!x.mine) continue;
    for (const s of jobShortages(x.job, index)) {
      needing.set(s.itemId, [...(needing.get(s.itemId) ?? []), x.job]);
      missing.set(s.itemId, (missing.get(s.itemId) ?? 0) + s.short);
    }
  }
  const spare = new Set(db.items.filter((i) => i.itemType === "spare_part").map((i) => i.id));
  const coming: PartOnTheWay[] = [];
  for (const order of db.purchaseOrders) {
    if (order.status !== "ordered" && order.status !== "partial") continue;
    for (const line of order.lines) {
      const left = line.qty - (line.receivedQty ?? 0);
      if (!line.itemId || !spare.has(line.itemId) || left <= 0) continue;
      coming.push({ itemId: line.itemId, qty: left, expected: order.expectedDate, jobs: needing.get(line.itemId) ?? [] });
    }
  }
  const ordered = new Set(coming.map((c) => c.itemId));
  const notOrdered: PartOnTheWay[] = [...missing]
    .filter(([itemId]) => !ordered.has(itemId))
    .map(([itemId, qty]) => ({ itemId, qty, expected: null, jobs: needing.get(itemId) ?? [] }));
  coming.sort(
    (a, b) => Number(b.jobs.length > 0) - Number(a.jobs.length > 0) || a.expected!.localeCompare(b.expected!),
  );

  return { current, next: work.filter((x) => x !== current), ready: ready.length, parts: [...notOrdered, ...coming] };
}
