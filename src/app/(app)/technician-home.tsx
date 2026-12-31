import type { Database, ServiceJob } from "@/lib/data/types";
import { jobArrivals } from "@/lib/audit";
import { getI18n } from "@/lib/i18n/server";
import { localName } from "@/lib/labels";
import { nextStage, technicianDay } from "@/lib/technician";
import { formatMoney } from "@/lib/money";
import { expenseBase } from "@/lib/queries";
import { daysBetween, formatDate, today } from "@/lib/dates";
import { Reminders } from "@/components/app/manager-dashboard";
import { CurrentPanel, NextPanel, PartsPanel, SpendingPanel } from "@/components/app/technician-dashboard";

/**
 * The technician's home page: the repair in hand, what is next, and the parts.
 * Only names, quantities and what they spent themselves leave the server here,
 * never a price.
 */
export async function TechnicianHome({ db, userId }: { db: Database; userId: string }) {
  const { locale, t } = await getI18n();
  const now = today();
  const { current, next, ready, parts } = technicianDay(db, userId, await jobArrivals());

  const customer = (id: string) => db.customers.find((c) => c.id === id);
  const itemName = (id: string) => localName(db.items.find((i) => i.id === id), locale);
  const jobName = (j: ServiceJob) => {
    const machine = db.items.find((i) => i.id === j.machineItemId);
    return (machine && localName(machine, locale)) || j.machineLabel || j.reportedFault || j.number;
  };

  // Their own spending and nobody else's.
  const spent = db.expenses
    .filter((e) => e.spentById === userId && e.date.slice(0, 7) === now.slice(0, 7))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const sum = (list: typeof spent) => list.reduce((total, e) => total + expenseBase(e), 0);
  const money = (n: number) => formatMoney(n, db.settings.baseCurrency, locale);

  return (
    <div className="grid gap-3 lg:gap-4">
      <Reminders rows={[{ n: ready, label: t("home.jobsReady"), href: "/service", dot: "bg-success" }]} />
      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-3 lg:gap-4 items-start">
        <div className="min-w-0 grid gap-3 lg:gap-4">
          <CurrentPanel
            waiting={next.some((x) => x.mine)}
            job={
              current && {
                id: current.job.id,
                name: jobName(current.job),
                fault: jobName(current.job) === current.job.reportedFault ? "" : current.job.reportedFault,
                customer: customer(current.job.customerId)?.name ?? "—",
                phone: customer(current.job.customerId)?.phone ?? "",
                status: current.job.status,
                next: nextStage(current.job.status, current.blocked),
                parts: current.parts.map((p) => ({ name: itemName(p.itemId), qty: p.qty, state: p.state })),
              }
            }
          />
          <NextPanel
            jobs={next.map(({ job, blocked, mine }) => ({
              id: job.id,
              name: jobName(job),
              customer: customer(job.customerId)?.name ?? "—",
              status: job.status,
              days: daysBetween(job.date, now),
              blocked,
              mine,
            }))}
          />
        </div>
        <div className="min-w-0 grid gap-3 lg:gap-4">
        <PartsPanel
          parts={parts.map((p) => ({
            name: itemName(p.itemId),
            qty: p.qty,
            inDays: p.expected === null ? null : daysBetween(now, p.expected),
            job: p.jobs[0] && { id: p.jobs[0].id, name: jobName(p.jobs[0]) },
          }))}
        />
        <SpendingPanel
          today={money(sum(spent.filter((e) => e.date === now)))}
          month={money(sum(spent))}
          rows={spent.slice(0, 5).map((e) => ({
            id: e.id,
            name: e.description || t(`expense.${e.category}`),
            date: formatDate(e.date, locale),
            amount: formatMoney(e.amount, e.currency, locale),
          }))}
        />
        </div>
      </div>
    </div>
  );
}
