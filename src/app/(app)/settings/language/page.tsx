import { getI18n } from "@/lib/i18n/server";
import { requireMember } from "@/lib/auth/server";
import { DEMO } from "@/lib/demo";
import { DemoRole } from "@/components/app/demo-role";
import { LocaleToggle } from "@/components/app/locale-toggle";
import { SettingsSection } from "@/components/app/settings-nav";

/** The one settings page everybody has: the language is each person's own. */
export default async function LanguageSettingsPage() {
  await requireMember();
  const { t } = await getI18n();
  return (
    <>
      <SettingsSection title={t("page.settings.language")} hint={t("settings.languageHint")}>
        <div className="max-w-xs">
          <LocaleToggle />
        </div>
      </SettingsSection>
      {DEMO && (
        <SettingsSection title={t("demo.role")} hint={t("demo.banner")}>
          <DemoRole />
        </SettingsSection>
      )}
    </>
  );
}
