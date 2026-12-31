"use client";

/**
 * The settings, one subject at a time: a list of names at the side and the
 * chosen one beside it. After the settings dialog of shadcn/ui's "sidebar-13"
 * block. On a phone the open one is a button that lists the rest.
 *
 * MIT License, Copyright (c) 2023 shadcn
 */

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/context";
import { LANGUAGE_PAGE } from "@/lib/permissions";
import { SETTINGS_TABS } from "@/lib/tabs";
import { useCan } from "@/components/app/member-context";
import { Picker } from "@/components/ui/picker";
import {
  IconChevronDown,
  IconWarehouse,
  IconCash,
  IconHistory,
  IconImport,
  IconLanguage,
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
  [LANGUAGE_PAGE]: IconLanguage,
  "/settings/warehouses": IconWarehouse,
  "/settings/users": IconUsers,
  "/settings/import": IconImport,
  "/settings/activity": IconHistory,
};

export function SettingsNav() {
  const t = useT();
  const pathname = usePathname();
  const router = useRouter();
  const full = useCan("settings", "edit");
  const here = SETTINGS_TABS.find((tab) => tab.href === pathname) ?? SETTINGS_TABS[0];
  const HereIcon = ICONS[here.href];

  // With only the language to set there is nothing to choose between.
  if (!full) return null;

  return (
    <nav aria-label={t("nav.settings")} className="lg:w-52 lg:shrink-0 lg:sticky lg:top-7 no-print">
      <div className="lg:hidden">
        <Picker
          label={t("nav.settings")}
          search={false}
          value={here.href}
          onChange={(href) => router.push(href)}
          options={SETTINGS_TABS.map((tab) => {
            const Icon = ICONS[tab.href];
            return {
              value: tab.href,
              label: t(tab.labelKey),
              node: (
                <span className="flex items-center gap-2.5">
                  <Icon size={18} className="shrink-0 text-muted" />
                  {t(tab.labelKey)}
                </span>
              ),
            };
          })}
          className="hit flex w-full sm:w-72 items-center gap-2.5 h-9 px-3 rounded-sm bg-sunken text-xs font-semibold"
        >
          <HereIcon size={18} className="shrink-0" />
          <span className="flex-1 text-start truncate">{t(here.labelKey)}</span>
          <IconChevronDown size={16} className="shrink-0 text-muted" />
        </Picker>
      </div>
      <ul className="hidden lg:flex flex-col gap-0.5">
        {SETTINGS_TABS.map((tab) => {
          const on = pathname === tab.href;
          const Icon = ICONS[tab.href];
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "flex items-center gap-2.5 h-9 px-3 rounded-sm text-xs whitespace-nowrap transition-colors",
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
    <section className="mb-8 last:mb-0">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          {hint && <p className="text-2xs text-muted mt-0.5 max-w-prose">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
