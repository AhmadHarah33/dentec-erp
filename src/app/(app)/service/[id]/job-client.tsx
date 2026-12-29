"use client";

import Link from "next/link";
import type { ServiceJob } from "@/lib/data/types";
import type { JobContext } from "@/lib/service-context";
import { useT } from "@/lib/i18n/context";
import { IconChevronStart } from "@/components/ui/icons";
import { Num } from "@/components/ui/primitives";
import { JobDetails, useJobs } from "@/components/app/job-details";
import { RecordHistory } from "@/components/app/record-history";

/** The open card as a page of its own: same content, room to read. */
export function JobClient({ job: saved, context }: { job: ServiceJob; context: JobContext }) {
  const t = useT();
  const { view, save, saving } = useJobs([saved]);
  const job = view[0];
  return (
    <div className="max-w-3xl mx-auto">
      <div className="flex items-center gap-3 mb-4 lg:mb-8 text-2xs text-muted">
        <Link
          href="/service"
          className="inline-flex items-center gap-1 h-11 lg:h-9 hover:text-ink transition-colors"
        >
          <IconChevronStart size={16} className="rtl:rotate-180" />
          {t("nav.service")}
        </Link>
        <Num>{job.number}</Num>
        {saving && (
          <span role="status" className="text-faint">
            {t("job.saving")}
          </span>
        )}
      </div>
      <JobDetails job={job} context={context} onPatch={(patch) => save(job.id, patch)} />
      <div className="mt-8">
        <RecordHistory collection="serviceJobs" id={job.id} area="service" />
      </div>
    </div>
  );
}
