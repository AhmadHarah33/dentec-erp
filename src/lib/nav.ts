import type { ComponentType, SVGProps } from "react";
import type { MessageKey } from "./i18n";
import type { Role } from "./data/types";
import { areaForPath, can } from "./permissions";
import { LANGUAGE_PAGE } from "./tabs";
import {
  IconCart,
  IconChart,
  IconCoins,
  IconDashboard,
  IconDocument,
  IconLayers,
  IconSettings,
  IconUsers,
  IconWrench,
} from "@/components/ui/icons";

type IconComponent = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

/** Which way the sidebar was left. The server reads it, so it never flickers. */
export const RAIL_COOKIE = "dentec_rail";

export interface NavItem {
  href: string;
  labelKey: MessageKey;
  icon: IconComponent;
  /** Other routes reached through tabs on this page; they light it up too. */
  also?: string[];
}

/**
 * Nine destinations in three groups, set apart by a gap and not named: what
 * is happening now, what we trade, and the money. Everything else is a tab
 * on one of these pages (see `tabs.ts`).
 */
export const NAV: NavItem[][] = [
  [
    { href: "/", labelKey: "nav.home", icon: IconDashboard },
    { href: "/service", labelKey: "nav.service", icon: IconWrench },
  ],
  [
    { href: "/invoices", labelKey: "nav.sales", icon: IconDocument, also: ["/quotes"] },
    { href: "/customers", labelKey: "nav.customers", icon: IconUsers },
    { href: "/purchases", labelKey: "nav.purchasing", icon: IconCart, also: ["/suppliers"] },
    {
      href: "/inventory",
      labelKey: "nav.stock",
      icon: IconLayers,
      also: ["/products", "/spare-parts", "/categories"],
    },
  ],
  [
    { href: "/accounting", labelKey: "nav.accounting", icon: IconCoins },
    { href: "/reports", labelKey: "nav.reports", icon: IconChart },
    { href: "/settings", labelKey: "nav.settings", icon: IconSettings },
  ],
];

/**
 * The destinations this role may open. A group left empty goes too. Everyone
 * keeps the settings: whoever may not change the company's opens on the language.
 */
export function navFor(role: Role): NavItem[][] {
  return NAV.map((group) =>
    group.flatMap((item) => {
      const area = areaForPath(item.href);
      if (!area || can(role, area, "own")) return [item];
      return item.href === "/settings" ? [{ ...item, href: LANGUAGE_PAGE }] : [];
    }),
  ).filter((group) => group.length > 0);
}

/**
 * The four pages on the phone's bottom bar, most used first for each role.
 * The fifth slot is always the menu, which holds everything.
 */
const PHONE_ORDER: Record<Role, string[]> = {
  owner: ["/", "/invoices", "/service", "/accounting"],
  accountant: ["/", "/accounting", "/invoices", "/purchases"],
  sales: ["/", "/invoices", "/customers", "/inventory"],
  technician: ["/", "/service", "/inventory", "/invoices"],
  service_lead: ["/", "/service", "/inventory", "/purchases"],
  viewer: ["/", "/invoices", "/service", "/accounting"],
};

export function phoneNavFor(role: Role): NavItem[] {
  const all = navFor(role).flat();
  return PHONE_ORDER[role].flatMap((href) => all.filter((i) => i.href === href));
}

/** Exact match for the home page, prefix match elsewhere. */
export function isActive(pathname: string, item: NavItem): boolean {
  if (item.href === "/") return pathname === "/";
  return [item.href, ...(item.also ?? [])].some(
    (href) => pathname === href || pathname.startsWith(href + "/"),
  );
}
