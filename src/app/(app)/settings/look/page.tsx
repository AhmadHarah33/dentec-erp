import { snapshot } from "@/lib/data/repository";
import { requireAccess } from "@/lib/auth/server";
import { LookSettings } from "@/components/app/look-settings";

export default async function LookSettingsPage() {
  await requireAccess("settings", "edit");
  const { settings } = await snapshot();
  return <LookSettings settings={settings} />;
}
