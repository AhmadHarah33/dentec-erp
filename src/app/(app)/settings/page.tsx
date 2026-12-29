import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { requireAccess } from "@/lib/auth/server";
import { SettingsSection } from "@/components/app/settings-nav";
import { SettingsForm } from "@/components/app/settings-form";

export default async function CompanySettingsPage() {
  await requireAccess("settings", "edit");
  const { t } = await getI18n();
  const { settings } = await snapshot();

  return (
    <SettingsSection title={t("page.settings.company")} hint={t("settings.companyHint")}>
      <SettingsForm
        settings={settings}
        fields={[
          { key: "companyName", label: "label.name", required: true },
          { key: "companyNameTr", label: "settings.nameLatin", ltr: true },
          { key: "phone", label: "label.phone", ltr: true },
          { key: "email", label: "label.email", ltr: true },
          { key: "address", label: "label.address", wide: true },
          { key: "taxNumber", label: "label.taxNumber", ltr: true },
          { key: "tradeRegistryNo", label: "settings.registry", ltr: true },
        ]}
      />
    </SettingsSection>
  );
}
