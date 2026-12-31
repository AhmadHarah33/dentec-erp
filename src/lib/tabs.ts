import type { MessageKey } from "./i18n";

/**
 * Tab strips, declared once so two sibling pages can never disagree about
 * which tabs exist or what order they come in.
 */
export interface TabDef {
  href: string;
  labelKey: MessageKey;
}

export const STOCK_TABS: TabDef[] = [
  { href: "/inventory", labelKey: "tab.stock" },
  { href: "/products", labelKey: "nav.products" },
  { href: "/spare-parts", labelKey: "nav.spareParts" },
  { href: "/categories", labelKey: "nav.categories" },
  { href: "/inventory/moves", labelKey: "tab.moves" },
];

export const SALES_TABS: TabDef[] = [
  { href: "/invoices", labelKey: "nav.invoices" },
  { href: "/quotes", labelKey: "nav.quotes" },
];

export const PURCHASING_TABS: TabDef[] = [
  { href: "/purchases", labelKey: "nav.purchases" },
  { href: "/suppliers", labelKey: "nav.suppliers" },
];

export const ACCOUNTING_TABS: TabDef[] = [
  { href: "/accounting", labelKey: "cash.title" },
  { href: "/accounting/payments", labelKey: "page.accounting.payments" },
  { href: "/accounting/expenses", labelKey: "page.accounting.expenses" },
  { href: "/accounting/debts", labelKey: "debts.title" },
  { href: "/accounting/rates", labelKey: "rates.title" },
];

export const REPORT_TABS: TabDef[] = [
  { href: "/reports", labelKey: "report.profit" },
  { href: "/reports/sales", labelKey: "report.sales" },
  { href: "/reports/stock", labelKey: "report.stock" },
];

/** The one part of the settings that is open to every role. */
export const LANGUAGE_PAGE = "/settings/language";

export const SETTINGS_TABS: TabDef[] = [
  { href: "/settings", labelKey: "settings.company" },
  { href: "/settings/money", labelKey: "settings.money" },
  { href: "/settings/documents", labelKey: "settings.documents" },
  { href: "/settings/look", labelKey: "settings.look" },
  { href: LANGUAGE_PAGE, labelKey: "page.settings.language" },
  { href: "/settings/warehouses", labelKey: "nav.warehouses" },
  { href: "/settings/users", labelKey: "nav.users" },
  { href: "/settings/import", labelKey: "nav.import" },
  { href: "/settings/activity", labelKey: "nav.activity" },
];
