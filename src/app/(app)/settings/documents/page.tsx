import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { requireAccess } from "@/lib/auth/server";
import { SettingsSection } from "@/components/app/settings-nav";
import { SettingsForm } from "@/components/app/settings-form";

export default async function DocumentSettingsPage() {
  await requireAccess("settings", "edit");
  const { t } = await getI18n();
  const { settings } = await snapshot();

  return (
    <>
      <SettingsSection title={t("settings.bank")} hint={t("settings.bankHint")}>
        <SettingsForm
          settings={settings}
          fields={[
            { key: "bankName", label: "settings.bankName" },
            { key: "bankAccountName", label: "settings.bankAccount" },
            { key: "iban", label: "settings.iban", ltr: true },
            { key: "swift", label: "settings.swift", ltr: true },
          ]}
        />
      </SettingsSection>
      <SettingsSection title={t("settings.warranty")} hint={t("settings.warrantyHint")}>
        <SettingsForm settings={settings} fields={[{ key: "warrantyTerms", label: "settings.warrantyText", kind: "long" }]} />
      </SettingsSection>
      <SettingsSection title={t("page.settings.numbering")} hint={t("settings.numberingHint")}>
        <SettingsForm
          settings={settings}
          fields={[
            { key: "invoicePrefix", label: "page.settings.invoicePrefix", kind: "prefix", required: true },
            { key: "purchasePrefix", label: "page.settings.purchasePrefix", kind: "prefix", required: true },
            { key: "servicePrefix", label: "page.settings.servicePrefix", kind: "prefix", required: true },
          ]}
        />
      </SettingsSection>
      <SettingsSection title={t("settings.turkey")} hint={t("settings.turkeyHint")}>
        <SettingsForm
          settings={settings}
          fields={[
            { key: "taxOffice", label: "settings.taxOffice", ltr: true },
            { key: "mersisNo", label: "settings.mersis", ltr: true },
          ]}
        />
      </SettingsSection>
    </>
  );
}
