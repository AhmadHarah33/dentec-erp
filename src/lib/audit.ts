/**
 * Reading the audit log. Server-only: the log holds before/after values for
 * every record, so who may read it is decided by the callers, never here.
 */

import "server-only";
import { database } from "@/lib/data/store";
import { DEMO } from "@/lib/demo";
import type { Area } from "@/lib/permissions";

export interface AuditRow {
  id: number;
  at: string;
  actorId: string | null;
  actorName: string;
  actorRole: string;
  collection: string;
  recordId: string;
  label: string;
  action: "insert" | "update" | "delete";
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
}

/** The permission area a collection belongs to: who may read its history. */
export const COLLECTION_AREA: Record<string, Area> = {
  settings: "settings",
  users: "settings",
  categories: "catalog",
  items: "catalog",
  warehouses: "inventory",
  customers: "customers",
  suppliers: "purchasing",
  purchaseOrders: "purchasing",
  quotes: "invoices",
  salesInvoices: "invoices",
  payments: "finance",
  expenses: "finance",
  cashEntries: "finance",
  serviceJobs: "service",
};

export const AUDIT_PAGE = 50;

function toRow(r: Record<string, unknown>): AuditRow {
  return {
    id: Number(r.id),
    at: new Date(r.at as string).toISOString(),
    actorId: (r.actor_id as string | null) ?? null,
    actorName: r.actor_name as string,
    actorRole: r.actor_role as string,
    collection: r.collection as string,
    recordId: r.record_id as string,
    label: r.label as string,
    action: r.action as AuditRow["action"],
    before: (r.before as AuditRow["before"]) ?? null,
    after: (r.after as AuditRow["after"]) ?? null,
  };
}

export async function listAudit(opts: {
  collection?: string;
  /** Any of these, for a reader who follows several kinds. */
  collections?: string[];
  /** Only what happened after this moment. */
  since?: string;
  recordId?: string;
  actorId?: string;
  /** Keyset cursor: only entries older than this id. */
  beforeId?: number;
  limit?: number;
}): Promise<AuditRow[]> {
  const limit = Math.min(opts.limit ?? AUDIT_PAGE, 200);
  if (DEMO) {
    const log = await (await import("@/lib/data/demo-store")).demoAudit();
    return log
      .filter(
        (r) =>
          (!opts.collection || r.collection === opts.collection) &&
          (!opts.collections || opts.collections.includes(r.collection)) &&
          (!opts.since || r.at > opts.since) &&
          (!opts.recordId || r.recordId === opts.recordId) &&
          (!opts.actorId || r.actorId === opts.actorId) &&
          (!opts.beforeId || r.id < opts.beforeId),
      )
      .slice(0, limit);
  }
  const sql = database();
  const rows = await sql`
    select * from erp.audit_log
    where (${opts.collection ?? null}::text is null or collection = ${opts.collection ?? null})
      and (${opts.collections ?? null}::text[] is null or collection = any(${opts.collections ?? null}::text[]))
      and (${opts.since ?? null}::timestamptz is null or at > ${opts.since ?? null}::timestamptz)
      and (${opts.recordId ?? null}::text is null or record_id = ${opts.recordId ?? null})
      and (${opts.actorId ?? null}::text is null or actor_id = ${opts.actorId ?? null})
      and (${opts.beforeId ?? null}::bigint is null or id < ${opts.beforeId ?? null})
    order by id desc
    limit ${limit}`;
  return rows.map(toRow);
}

/**
 * Job id → when it entered the stage it is in now. The log already records
 * every change of status, so the board needs no column of its own for it.
 * Jobs older than the log are absent. Times only, no values: safe for anyone
 * who may see the board.
 */
export async function jobArrivals(): Promise<Record<string, string>> {
  if (DEMO) return (await import("@/lib/data/demo-store")).demoJobArrivals();
  const rows = await database()`
    select record_id, max(at) as at from erp.audit_log
    where collection = 'serviceJobs' and after ? 'status'
    group by record_id`;
  return Object.fromEntries(rows.map((r) => [r.record_id as string, new Date(r.at as string).toISOString()]));
}
