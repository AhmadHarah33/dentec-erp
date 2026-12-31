import { snapshot } from "@/lib/data/repository";
import { jobArrivals } from "@/lib/audit";
import type { ServiceJob } from "@/lib/data/types";
import { getI18n } from "@/lib/i18n/server";
import { jobContext } from "@/lib/service-context";
import { ServiceClient } from "./service-client";
import { requireAccess } from "@/lib/auth/server";

export default async function ServicePage() {
  const member = await requireAccess("service", "view");
  const { locale } = await getI18n();
  const db = await snapshot();

  // Newest arrival first inside a column: a card that is moved goes to the top
  // of its new stage, for everyone. A job from before the log counts from its date.
  const arrivals = await jobArrivals();
  const since = (j: ServiceJob) => arrivals[j.id] ?? j.date;
  const jobs = [...db.serviceJobs].sort(
    (a, b) => since(b).localeCompare(since(a)) || b.date.localeCompare(a.date),
  );

  return <ServiceClient jobs={jobs} context={jobContext(db, { id: member.user.id, role: member.role }, jobs)} locale={locale} />;
}
