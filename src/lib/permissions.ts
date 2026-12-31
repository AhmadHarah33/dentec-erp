/**
 * Who may do what. The single source of truth for permissions: server
 * actions check it before writing, pages check it before rendering, and the
 * navigation and buttons read it so nobody is offered what they would be
 * refused. Keep it a pure table — no I/O — so client components can import it.
 *
 * Levels are ordered: none < own < view < limited < edit.
 *
 *   own      only the records this person made (invoices alone use it)
 *   view     read the area
 *   limited  a deliberate subset of edit, spelled out per area below
 *   edit     everything in the area
 *
 * The table is the one agreed in RELEASE-PLAN.md.
 */

import type { ID, Role } from "./data/types";

export type Area =
  | "catalog" // products, spare parts, categories
  | "inventory" // stock levels, moves, adjustments, transfers
  | "customers"
  | "purchasing" // suppliers and purchase orders
  | "invoices"
  | "finance" // payments, expenses, accounting
  | "service"
  | "reports"
  | "settings"; // company settings, warehouses, users, import, audit log

export type Level = "none" | "own" | "view" | "limited" | "edit";

const RANK: Record<Level, number> = { none: 0, own: 1, view: 2, limited: 3, edit: 4 };

/**
 * `own` on invoices: write quotes and draft invoices and see one's own; not
 * issue them (technicians, who also sell).
 * `limited` means, per area:
 *   catalog  — add items and edit them, prices included; not delete one, nor
 *              touch the categories (accountant)
 *   invoices — create, edit and issue drafts; not void, record payments or
 *              delete anything issued (sales)
 *   reports  — no cost, margin or stock valuation (sales, service_lead)
 */
export const MATRIX: Record<Role, Record<Area, Level>> = {
  owner: {
    catalog: "edit",
    inventory: "edit",
    customers: "edit",
    purchasing: "edit",
    invoices: "edit",
    finance: "edit",
    service: "edit",
    reports: "edit",
    settings: "edit",
  },
  accountant: {
    catalog: "limited",
    inventory: "view",
    customers: "edit",
    purchasing: "edit",
    invoices: "edit",
    finance: "edit",
    service: "view",
    reports: "edit",
    settings: "none",
  },
  sales: {
    catalog: "view",
    inventory: "view",
    customers: "edit",
    purchasing: "view",
    invoices: "limited",
    finance: "none",
    service: "view",
    reports: "limited",
    settings: "none",
  },
  technician: {
    catalog: "view",
    // Technicians consume parts through service jobs, which is a service
    // write; they do not adjust or transfer stock directly.
    inventory: "view",
    customers: "view",
    purchasing: "none",
    invoices: "own",
    finance: "none",
    service: "edit",
    reports: "none",
    settings: "none",
  },
  // Head of technical service: a technician who also runs the parts side —
  // stock counts and moves, supplier and purchase-order visibility, and
  // cost-free reports (the same `limited` view as sales).
  service_lead: {
    catalog: "view",
    inventory: "edit",
    customers: "view",
    purchasing: "view",
    invoices: "own",
    finance: "none",
    service: "edit",
    reports: "limited",
    settings: "none",
  },
  viewer: {
    catalog: "view",
    inventory: "view",
    customers: "view",
    purchasing: "view",
    invoices: "view",
    finance: "view",
    service: "view",
    reports: "edit",
    settings: "none",
  },
};

/**
 * Who may see what things cost Dentec: item cost, margin, stock value,
 * landed cost. The same people who get the full reports (owner, accountant,
 * viewer); sales, technicians and the service lead get the cost-free view.
 */
export function seesCost(role: Role): boolean {
  return can(role, "reports", "edit");
}

/**
 * Items as `role` may see them. Cost is zeroed on the server, before the data
 * is serialised: hiding a column still ships the numbers to the browser.
 */
export function withoutCost<T extends { cost: number }>(items: T[], role: Role): T[] {
  return seesCost(role) ? items : items.map((item) => ({ ...item, cost: 0 }));
}

export function levelOf(role: Role, area: Area): Level {
  return MATRIX[role]?.[area] ?? "none";
}

/**
 * What a check may ask for. `draft` is not a level but a question: may they
 * write a draft? `own` ranks below `view` because it sees less, yet it writes
 * and `view` does not, so asking for `own` answers reading only.
 */
export type Need = Level | "draft";

/** True when `role` has at least `needed` on `area`. */
export function can(role: Role, area: Area, needed: Need): boolean {
  if (needed === "draft") return ["own", "limited", "edit"].includes(levelOf(role, area));
  return RANK[levelOf(role, area)] >= RANK[needed];
}

/**
 * May this person open this invoice or quote? Everyone who sees invoices may;
 * a technician, only the ones they sold.
 */
export function opensDocument(who: { id: ID; role: Role }, doc: { sellerId?: ID | null }): boolean {
  return can(who.role, "invoices", "view") || (can(who.role, "invoices", "own") && doc.sellerId === who.id);
}

/** The one part of the settings that is open to every role. */
export const LANGUAGE_PAGE = "/settings/language";

/** The area a route belongs to, for page guards and the sidebar. */
export function areaForPath(pathname: string): Area | null {
  const first = pathname.split("/")[1] ?? "";
  switch (first) {
    case "":
      return null; // the dashboard: every member
    case "products":
    case "spare-parts":
    case "categories":
      return "catalog";
    case "inventory":
      return "inventory";
    case "customers":
      return "customers";
    case "suppliers":
    case "purchases":
      return "purchasing";
    case "invoices":
    case "quotes":
      return "invoices";
    case "accounting":
      return "finance";
    case "service":
      return "service";
    case "reports":
      return "reports";
    case "settings":
      return "settings";
    default:
      return null;
  }
}

/**
 * May this role open this address at all? Asked before anything is drawn, so a
 * link someone may not follow is a plain redirect. Each page still makes its
 * own check, which is the one that counts.
 */
export function opensPath(role: Role, pathname: string): boolean {
  const area = areaForPath(pathname);
  if (!area || pathname === LANGUAGE_PAGE) return true;
  if (area === "settings") return can(role, area, "edit");
  if (/\/(new|edit)$/.test(pathname)) return can(role, area, area === "invoices" ? "draft" : "edit");
  return can(role, area, area === "invoices" ? "own" : "view");
}

/**
 * What the dashboard leads with. This used to be a cookie anyone could flip;
 * it now follows the signed-in person's role.
 */
export type DashboardFocus = "owner" | "accounting" | "service";

export function dashboardFocus(role: Role): DashboardFocus {
  if (role === "accountant") return "accounting";
  if (role === "technician" || role === "service_lead") return "service";
  return "owner";
}

export const ROLES: Role[] = ["owner", "accountant", "sales", "technician", "viewer"];
