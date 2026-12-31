import type { MessageKey } from "@/lib/i18n";
import { getI18n } from "@/lib/i18n/server";
import { REPORT_TABS } from "@/lib/tabs";
import { PageHeader } from "@/components/ui/page";
import { PageTabs } from "@/components/ui/tabs";

export async function ReportsHeader({ title, subtitle, full }: { title: MessageKey; subtitle: MessageKey; full: boolean }) {
  const { t } = await getI18n();
  // Profit is for the people who may see cost.
  const tabs = REPORT_TABS.filter((x) => full || x.href !== "/reports");
  return (
    <>
      <PageHeader title={t(title)} subtitle={t(subtitle)} />
      <PageTabs tabs={tabs.map((x) => ({ href: x.href, label: t(x.labelKey) }))} />
    </>
  );
}
