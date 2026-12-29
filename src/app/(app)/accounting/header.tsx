"use client";

import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n";
import { ACCOUNTING_TABS } from "@/lib/tabs";
import { PageHeader } from "@/components/ui/page";
import { PageTabs } from "@/components/ui/tabs";

export function AccountingHeader({ title, subtitle }: { title: MessageKey; subtitle: MessageKey }) {
  const t = useT();
  return (
    <>
      <PageHeader title={t(title)} subtitle={t(subtitle)} />
      <PageTabs tabs={ACCOUNTING_TABS.map((x) => ({ href: x.href, label: t(x.labelKey) }))} />
    </>
  );
}
