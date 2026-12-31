import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { requireAccess } from "@/lib/auth/server";
import { currenciesOf, usedCurrencies } from "@/lib/money-forms";
import { SettingsSection } from "@/components/app/settings-nav";
import { SettingsForm } from "@/components/app/settings-form";
import { RatesForm } from "@/components/app/rates-form";
import { BaseCurrency } from "@/components/app/base-currency";
import { hasMoneyRecords } from "@/lib/queries";

export default async function MoneySettingsPage() {
  await requireAccess("settings", "edit");
  const { t } = await getI18n();
  const db = await snapshot();

  return (
    <>
      <SettingsSection title={t("label.baseCurrency")} hint={t("settings.baseHint")}>
        <BaseCurrency code={db.settings.baseCurrency} locked={hasMoneyRecords(db)} />
      </SettingsSection>
      <SettingsSection title={t("page.settings.currencies")}>
        <RatesForm currencies={currenciesOf(db)} used={usedCurrencies(db)} />
      </SettingsSection>
      <SettingsSection title={t("settings.startValues")} hint={t("settings.startValuesHint")}>
        <SettingsForm
          settings={db.settings}
          fields={[
            { key: "defaultTaxRate", label: "settings.tax", kind: "number", hint: "settings.taxHint" },
            { key: "lowStockDefault", label: "label.minStock", kind: "number", hint: "item.minHint" },
          ]}
        />
      </SettingsSection>
    </>
  );
}
