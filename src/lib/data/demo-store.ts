/**
 * The showcase copy's data: no database, everything in memory.
 *
 * The demo business ships with the app as `demo-snapshot.json` (made by
 * scripts/build-demo-snapshot.ts from the seeded demo data). On first use it is
 * loaded into memory with every date moved forward by the number of days since
 * the snapshot was taken, so "this month", "overdue" and the sales trend always
 * look current instead of aging.
 *
 * Changes a visitor makes live in this server instance only. A new instance
 * (a cold start, or another serverless worker) starts again from the snapshot,
 * which is what a showcase wants: nothing a visitor does can break it for the
 * next person.
 *
 * Same contract as the Postgres store — a read gives a snapshot, a write runs
 * against a private copy and replaces the collections it touched — so none of
 * the server actions know the difference. State is on `globalThis` for the
 * reason documented in store.ts.
 */

import { addDays, daysBetween, today } from "@/lib/dates";
import type { AuditRow } from "@/lib/audit";
import { diffDatabases, type Actor } from "./audit-diff";
import { lazyDraft } from "./draft";
import type { Database, Role } from "./types";

interface DemoState {
  db: Database | null;
  loading: Promise<Database> | null;
  /** Writes run one at a time, like the advisory lock in the real store. */
  queue: Promise<unknown>;
  /** Job id → when it last changed stage. The real store reads this from the audit log. */
  arrivals?: Record<string, string>;
  /** The activity log, newest first. */
  log?: AuditRow[];
  /** User id → when they last opened the bell. */
  bellSeen?: Record<string, string>;
}

const KEY = Symbol.for("dentec.demo-store");
const holder = globalThis as unknown as Record<symbol, DemoState | undefined>;
const state: DemoState = (holder[KEY] ??= { db: null, loading: null, queue: Promise.resolve() });

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Move every date and timestamp in a value forward by `days`, leaving everything else alone. */
function shift(value: unknown, days: number): unknown {
  if (typeof value === "string") {
    if (DATE.test(value)) return addDays(value, days);
    if (TIMESTAMP.test(value)) return new Date(Date.parse(value) + days * 86_400_000).toISOString();
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => shift(v, days));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shift(v, days)]));
  }
  return value;
}

async function load(): Promise<Database> {
  const file = (await import("./demo-snapshot.json")).default as unknown as { takenOn: string; database: Database };
  const days = Math.max(0, daysBetween(file.takenOn, today()));
  return shift(file.database, days) as Database;
}

export async function demoGetDb(): Promise<Database> {
  if (state.db) return state.db;
  state.loading ??= load().then((db) => {
    state.db = db;
    return db;
  });
  return state.loading;
}

/**
 * The snapshot has no log of its own, so its history is told from the records:
 * each one was added on its own date by the person whose work it is.
 */
function pastActivity(db: Database): AuditRow[] {
  const by = (role: Role) => db.users.find((u) => u.role === role);
  const rows = (
    [
      ["salesInvoices", db.salesInvoices, "sales"],
      ["payments", db.payments, "accountant"],
      ["expenses", db.expenses, "accountant"],
      ["purchaseOrders", db.purchaseOrders, "owner"],
      ["serviceJobs", db.serviceJobs, "technician"],
    ] as const
  ).flatMap(([collection, records, role]) =>
    records.map((r, i) => {
      const who = by(role);
      const at = `${r.date}T${String(6 + (i % 8)).padStart(2, "0")}:${String((i * 17) % 60).padStart(2, "0")}:00.000Z`;
      return {
        id: 0,
        at,
        actorId: who?.id ?? null,
        actorName: who?.name ?? "",
        actorRole: role,
        collection,
        recordId: r.id,
        label: "number" in r ? r.number : "description" in r && r.description ? r.description : r.id,
        action: "insert" as const,
        before: null,
        after: { ...r } as Record<string, unknown>,
      };
    }),
  );
  const now = new Date().toISOString();
  return rows
    .filter((r) => r.at <= now)
    .sort((a, b) => b.at.localeCompare(a.at))
    .map((r, i, all) => ({ ...r, id: all.length - i }));
}

export async function demoAudit(): Promise<AuditRow[]> {
  return (state.log ??= pastActivity(await demoGetDb()));
}

export async function demoMutate<T>(fn: (db: Database) => T | Promise<T>, actor: Actor): Promise<T> {
  const run = state.queue.then(async () => {
    const current = await demoGetDb();
    const { draft, touched } = lazyDraft(current);
    const result = await fn(draft);
    // A callback that threw never gets here, so nothing half-written is kept.
    const next = { ...current } as Record<string, unknown>;
    for (const name of touched()) next[name] = (draft as unknown as Record<string, unknown>)[name];
    const before = new Map(current.serviceJobs.map((j) => [j.id, j.status]));
    for (const job of (next as unknown as Database).serviceJobs) {
      if (before.get(job.id) !== job.status) (state.arrivals ??= {})[job.id] = new Date().toISOString();
    }
    const log = await demoAudit();
    const at = new Date().toISOString();
    const entries = diffDatabases(current, next as unknown as Database, touched()).map((e, i) => ({
      id: (log[0]?.id ?? 0) + i + 1,
      at,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      collection: e.collection,
      recordId: e.record_id,
      label: e.label,
      action: e.action,
      before: e.before,
      after: e.after,
    }));
    state.log = [...entries.reverse(), ...log];
    state.db = next as unknown as Database;
    return result;
  });
  state.queue = run.catch(() => undefined);
  return run;
}

export const demoJobArrivals = (): Record<string, string> => state.arrivals ?? {};

export const demoBellSeen = (): Record<string, string> => (state.bellSeen ??= {});
