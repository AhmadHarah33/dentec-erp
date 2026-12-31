import { snapshot } from "@/lib/data/repository";
import { requireAccess } from "@/lib/auth/server";
import { getI18n } from "@/lib/i18n/server";
import { seesCost, withoutCost } from "@/lib/permissions";
import { localName } from "@/lib/labels";
import { round2 } from "@/lib/money";
import { addDays, addMonths, startOfMonth, today } from "@/lib/dates";
import { invoiceTotalBase, isLive } from "@/lib/queries";
import { salesBy, type SalesBy } from "@/lib/reports";
import { ReportsHeader } from "../header";
import { SalesClient } from "./sales-client";

const DAY = /^\d{4}-\d{2}-\d{2}$/;

export default async function SalesReportPage({ searchParams }: { searchParams: Promise<{ from?: string; to?: string }> }) {
  const member = await requireAccess("reports", "limited");
  const full = seesCost(member.role);
  const asked = await searchParams;
  const { t, locale } = await getI18n();
  const db = await snapshot();
  const now = today();
  const to = asked.to && DAY.test(asked.to) ? asked.to : now;
  const from = asked.from && DAY.test(asked.from) ? asked.from : addMonths(startOfMonth(now), -2);

  // Added up here: the browser gets totals, never the invoices, and no cost
  // for those who may not see it.
  const source = {
    salesInvoices: db.salesInvoices,
    items: withoutCost(db.items, member.role),
    stockMoves: full ? db.stockMoves : [],
    serviceJobs: db.serviceJobs,
  };
  const names: Record<SalesBy, Map<string, string>> = {
    item: new Map(db.items.map((i) => [i.id, localName(i, locale)])),
    customer: new Map(db.customers.map((c) => [c.id, c.name])),
    seller: new Map(db.users.map((u) => [u.id, u.name])),
  };
  const none = { item: t("report.noItem"), customer: "—", seller: t("report.noSeller") };
  const table = (by: SalesBy) =>
    salesBy(source, by, from, to).map((r) => ({ ...r, name: names[by].get(r.id) ?? none[by] }));

  const live = db.salesInvoices.filter((i) => isLive(i) && i.date >= from && i.date <= to);
  const months: { month: string; value: number; count: number }[] = [];
  const first = live.reduce((a, i) => (i.date < a ? i.date : a), to);
  for (let m = startOfMonth(from > first ? from : first); m <= to; m = addMonths(m, 1)) {
    const rows = live.filter((i) => i.date.slice(0, 7) === m.slice(0, 7));
    months.push({ month: m, value: round2(rows.reduce((s, i) => s + invoiceTotalBase(i), 0)), count: rows.length });
  }
  const year = `${now.slice(0, 4)}-01-01`;
  return (
    <>
      <ReportsHeader title="report.sales" subtitle="report.salesHint" full={full} />
      <SalesClient
        from={from}
        to={to}
        presets={[
          { key: "report.thisMonth", from: startOfMonth(now), to: now },
          { key: "report.last3Months", from: addMonths(startOfMonth(now), -2), to: now },
          { key: "report.thisYear", from: year, to: now },
          { key: "report.lastYear", from: `${Number(now.slice(0, 4)) - 1}-01-01`, to: addDays(year, -1) },
        ]}
        total={round2(live.reduce((s, i) => s + invoiceTotalBase(i), 0))}
        count={live.length}
        months={months}
        tables={{ item: table("item"), customer: table("customer"), seller: table("seller") }}
        currency={db.settings.baseCurrency}
        full={full}
      />
    </>
  );
}
