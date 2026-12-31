import type { ReactNode } from "react";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/page";
import { SettingsNav } from "@/components/app/settings-nav";

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const { t } = await getI18n();
  return (
    <>
      <PageHeader title={t("nav.settings")} />
      <div className="lg:flex lg:items-start lg:gap-10">
        <SettingsNav />
        <div className="flex-1 min-w-0 max-lg:mt-4">{children}</div>
      </div>
    </>
  );
}
