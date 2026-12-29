import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { jobContext } from "@/lib/service-context";
import { ServiceClient } from "./service-client";
import { requireAccess } from "@/lib/auth/server";

export default async function ServicePage() {
  const member = await requireAccess("service", "view");
  const { locale } = await getI18n();
  const db = await snapshot();

  // Oldest first inside a column: the job that has waited longest sits on top,
  // which is the order the workshop should clear them in.
  const jobs = [...db.serviceJobs].sort((a, b) => (a.date > b.date ? 1 : -1));

  return <ServiceClient jobs={jobs} context={jobContext(db, member.role, jobs)} locale={locale} />;
}
