import { notFound } from "next/navigation";
import { snapshot } from "@/lib/data/repository";
import { jobContext } from "@/lib/service-context";
import { requireAccess } from "@/lib/auth/server";
import { JobClient } from "./job-client";

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireAccess("service", "view");
  const { id } = await params;
  const db = await snapshot();

  const job = db.serviceJobs.find((j) => j.id === id);
  if (!job) notFound();

  return <JobClient job={job} context={jobContext(db, { id: member.user.id, role: member.role }, [job])} />;
}
