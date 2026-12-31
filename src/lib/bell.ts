/**
 * The bell: what other people did that this person should know about. It is
 * read out of the audit log, so nothing has to remember to announce itself.
 * What stands open now belongs on the dashboard; the bell only says what
 * happened.
 */

import "server-only";
import type { AuditRow } from "./audit";
import { nameOf, type Translate } from "./audit-words";
import type { CashEntry, CurrencyCode, Database, Expense, ID, Payment, Role } from "./data/types";
import { formatMoney } from "./money";
import { can, opensDocument } from "./permissions";

/** How far back it looks, and how much it shows. */
export const BELL_DAYS = 14;
export const BELL_SHOWN = 30;
/** For someone who has never opened it: older than this is not news. */
export const BELL_NEW_DAYS = 2;

export const BELL_COLLECTIONS = [
  "payments",
  "quotes",
  "salesInvoices",
  "serviceJobs",
  "purchaseOrders",
  "expenses",
  "cashEntries",
];

export interface BellEvent {
  id: number;
  at: string;
  text: string;
  href: string;
}

interface Reader {
  id: ID;
  role: Role;
}

/** `log` newest first. A record that changed the same way twice is told once. */
export function bellEvents(log: AuditRow[], db: Database, me: Reader, locale: string, t: Translate): BellEvent[] {
  const told = new Set<string>();
  const out: BellEvent[] = [];
  for (const r of log) {
    if (r.actorId === me.id || r.action === "delete") continue;
    const e = eventOf(r, db, me, locale, t);
    if (!e || told.has(e.href + e.text)) continue;
    told.add(e.href + e.text);
    out.push({ id: r.id, at: r.at, ...e });
    if (out.length === BELL_SHOWN) break;
  }
  return out;
}

/** A name or a number keeps its own direction inside the sentence. */
const iso = (s: string) => `\u2068${s}\u2069`;

function eventOf(
  r: AuditRow,
  db: Database,
  me: Reader,
  locale: string,
  t: Translate,
): { text: string; href: string } | null {
  const status = r.after?.status;
  const by = iso(r.actorName || t("audit.system"));
  const money = (amount: number, currency: CurrencyCode) => iso(formatMoney(amount, currency, locale));
  const name = (id: string | null | undefined) => iso((id && nameOf(db, id, locale)) || "—");

  switch (r.collection) {
    case "payments": {
      const p = r.after as unknown as Payment;
      if (r.action !== "insert" || !can(me.role, "finance", "view")) return null;
      return {
        text: t(p.direction === "in" ? "bell.paidIn" : "bell.paidOut", {
          name: name(p.partyId),
          amount: money(p.amount, p.currency),
        }),
        href: "/accounting/payments",
      };
    }
    case "expenses": {
      const x = r.after as unknown as Expense;
      if (r.action !== "insert" || me.role !== "owner") return null;
      return {
        text: t("bell.expense", { by, what: iso(t(`expense.${x.category}`)), amount: money(x.amount, x.currency) }),
        href: "/accounting/expenses",
      };
    }
    case "cashEntries": {
      const c = r.after as unknown as CashEntry;
      if (r.action !== "insert" || c.kind !== "count" || c.amount === 0 || !can(me.role, "finance", "view")) return null;
      return {
        text: t(c.amount < 0 ? "bell.cashShort" : "bell.cashOver", { amount: money(Math.abs(c.amount), c.currency) }),
        href: "/accounting",
      };
    }
    case "quotes": {
      const q = db.quotes.find((x) => x.id === r.recordId);
      if (!q || !opensDocument(me, q) || (status !== "accepted" && status !== "declined")) return null;
      return {
        text: t(status === "accepted" ? "bell.quoteYes" : "bell.quoteNo", { name: name(q.customerId), number: iso(q.number) }),
        href: `/quotes/${q.id}`,
      };
    }
    case "salesInvoices": {
      const i = db.salesInvoices.find((x) => x.id === r.recordId);
      if (!i || !opensDocument(me, i)) return null;
      // A draft from someone who cannot issue it waits for someone who can.
      if (r.action === "insert" && i.status === "draft") {
        const byRole = r.actorRole as Role;
        if (can(byRole, "invoices", "limited") || !can(me.role, "invoices", "limited")) return null;
        return { text: t("bell.draft", { by, name: name(i.customerId) }), href: `/invoices/${i.id}` };
      }
      if (r.action === "update" && status === "issued" && i.sellerId === me.id) {
        return { text: t("bell.issued", { number: iso(i.number), name: name(i.customerId) }), href: `/invoices/${i.id}` };
      }
      return null;
    }
    case "serviceJobs": {
      const j = db.serviceJobs.find((x) => x.id === r.recordId);
      if (!j || !can(me.role, "service", "view")) return null;
      const vars = { number: iso(j.number), name: name(j.customerId) };
      const href = `/service/${j.id}`;
      if (r.after?.technicianId === me.id) return { text: t("bell.assigned", vars), href };
      if (r.action === "insert" && !j.technicianId && can(me.role, "service", "edit")) {
        return { text: t("bell.newJob", vars), href };
      }
      // Whoever calls the customer and writes the invoice.
      if (r.action === "update" && status === "done" && can(me.role, "invoices", "limited")) {
        return { text: t("bell.jobDone", vars), href };
      }
      return null;
    }
    case "purchaseOrders": {
      const o = db.purchaseOrders.find((x) => x.id === r.recordId);
      if (!o || !can(me.role, "inventory", "view") || (status !== "received" && status !== "partial")) return null;
      return {
        text: t(status === "received" ? "bell.arrived" : "bell.arrivedPart", {
          number: iso(o.number),
          name: name(o.supplierId),
        }),
        // A technician may not open the order, and only needs to know the parts are here.
        href: can(me.role, "purchasing", "view") ? `/purchases/${o.id}` : "/inventory",
      };
    }
  }
  return null;
}
