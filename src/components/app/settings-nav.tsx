"use client";

/**
 * The settings, one subject at a time: a list of names at the side and the
 * chosen one beside it. After the settings dialog of shadcn/ui's "sidebar-13"
 * block. On a phone the names are a strip that scrolls.
 *
 * MIT License, Copyright (c) 2023 shadcn
 */

import { useEffect, useRef, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/context";
import { SETTINGS_TABS } from "@/lib/tabs";
import {
  IconWarehouse,
  IconCash,
  IconHistory,
  IconImport,
  IconDocument,
  IconPalette,
  IconStore,
  IconUsers,
} from "@/components/ui/icons";

const ICONS: Record<string, typeof IconStore> = {
  "/settings": IconStore,
  "/settings/money": IconCash,
  "/settings/documents": IconDocument,
  "/settings/look": IconPalette,
  "/settings/warehouses": IconWarehouse,
  "/settings/users": IconUsers,
  "/settings/import": IconImport,
  "/settings/activity": IconHistory,
};

export function SettingsNav() {
  const t = useT();
  const pathname = usePathname();
  const current = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [pathname]);

  return (
    <nav
      aria-label={t("nav.settings")}
      className="max-lg:-mx-4 max-lg:px-4 max-lg:pb-2 max-lg:overflow-x-auto max-lg:hairline-b lg:w-56 lg:shrink-0 lg:sticky lg:top-7 [scrollbar-width:none] no-print"
    >
      <ul className="flex lg:flex-col gap-1">
        {SETTINGS_TABS.map((tab) => {
          const on = pathname === tab.href;
          const Icon = ICONS[tab.href];
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                ref={on ? current : undefined}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 h-11 lg:h-10 px-3 rounded-sm text-xs whitespace-nowrap transition-colors",
                  on ? "bg-sunken text-ink font-semibold" : "text-muted hover:text-ink hover:bg-sunken/60",
                )}
              >
                <Icon size={18} className="shrink-0" />
                {t(tab.labelKey)}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** One subject: its name, what it is for, its main action, then its content. */
export function SettingsSection({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="mb-10 last:mb-0">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h2 className="text-base font-semibold">{title}</h2>
          {hint && <p className="text-xs text-muted mt-0.5 max-w-prose">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
