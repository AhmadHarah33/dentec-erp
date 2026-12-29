"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/context";
import { IconCart, IconDocument, IconPlus, IconReceipt, IconQuote, IconUsers, IconWrench } from "@/components/ui/icons";
import type { MessageKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { RailLabel, ROW } from "./rail";
import { useMember } from "./member-context";
import { can, type Area, type Need } from "@/lib/permissions";

const ITEMS: { href: string; labelKey: MessageKey; icon: typeof IconDocument; area: Area; level: Need }[] = [
  { href: "/invoices/new", labelKey: "dash.newInvoice", icon: IconDocument, area: "invoices", level: "draft" },
  { href: "/quotes/new", labelKey: "quote.new", icon: IconQuote, area: "invoices", level: "draft" },
  { href: "/purchases/new", labelKey: "dash.newPurchase", icon: IconCart, area: "purchasing", level: "edit" },
  { href: "/service?new=job", labelKey: "dash.newJob", icon: IconWrench, area: "service", level: "edit" },
  { href: "/customers?new=customer", labelKey: "page.customers.new", icon: IconUsers, area: "customers", level: "edit" },
  { href: "/accounting/expenses?new=expense", labelKey: "page.accounting.newExpense", icon: IconReceipt, area: "finance", level: "edit" },
];

/** What this business records daily, reachable from any page. Desktop only: a
 *  phone has the same actions on the home page. */
export function QuickCreate() {
  const t = useT();
  const { role } = useMember();
  const items = ITEMS.filter((item) => can(role, item.area, item.level));
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // Nothing this role can create: no button at all.
  if (items.length === 0) return null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        data-tip={t("shell.create")}
        className={cn(ROW, "w-full h-10 text-ink hover:bg-cream/60", open && "bg-cream/60")}
      >
        <IconPlus size={20} className="shrink-0" />
        <RailLabel>{t("shell.create")}</RailLabel>
      </button>

      {open && (
        <div
          role="menu"
          className="anim-pop absolute top-full start-0 mt-1.5 group-data-[folded]/rail:top-0 group-data-[folded]/rail:start-full group-data-[folded]/rail:mt-0 group-data-[folded]/rail:ms-2.5 w-52 bg-surface border border-line rounded-lg shadow-pop overflow-hidden z-40"
        >
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex items-center gap-3 px-3 h-11 text-xs hover:bg-sunken transition-colors"
            >
              <item.icon size={16} className="text-muted shrink-0" />
              {t(item.labelKey)}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
