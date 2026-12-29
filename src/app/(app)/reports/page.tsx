import { redirect } from "next/navigation";
import { snapshot } from "@/lib/data/repository";
import { requireAccess } from "@/lib/auth/server";
import { seesCost } from "@/lib/permissions";
import { profitByMonth, reportYears } from "@/lib/reports";
import { ReportsHeader } from "./header";
import { ProfitClient } from "./profit-client";

export default async function ProfitPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const member = await requireAccess("reports", "limited");
  if (!seesCost(member.role)) redirect("/reports/sales");
  const db = await snapshot();
  const years = reportYears(db);
  const asked = Number((await searchParams).year);
  const year = years.includes(asked) ? asked : years[0];
  return (
    <>
      <ReportsHeader title="report.profit" subtitle="report.profitHint" full />
      <ProfitClient rows={profitByMonth(db, year)} year={year} years={years} currency={db.settings.baseCurrency} />
    </>
  );
}
