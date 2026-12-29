import type { CurrencyCode, Database } from "@/lib/data/types";
import { listAudit, jobArrivals, type AuditRow } from "@/lib/audit";
import { getI18n } from "@/lib/i18n/server";
import { withNames, type MessageKey } from "@/lib/i18n";
import { stageNames } from "@/lib/job-template";
import { serviceKey } from "@/lib/labels";
import { moneyFlow, moneyMetrics, repairsNow } from "@/lib/manager";
import { formatMoneyWhole } from "@/lib/money";
import { addDays, addMonths, formatDate, startOfMonth, today } from "@/lib/dates";
import { buildStockIndex, lowStock } from "@/lib/stock";
import { overdueInvoices } from "@/lib/queries";
import { PeriodToggle, QuickAction } from "@/components/ui/dashboard";
import { IconDocument, IconLayers, IconReceipt, IconWrench } from "@/components/ui/icons";
import {
  ActivityPanel,
  FlowPanel,
  MetricTabs,
  Reminders,
  StagePanel,
  StuckPanel,
  TeamPanel,
  type ActivityRow,
} from "@/components/app/manager-dashboard";

const PERIODS = { "1": 1, "3": 3, "12": 12 } as const;
const STUCK_SHOWN = 5;
const ACTIVITY_SHOWN = 6;

/**
 * The owner's home page: is the company making money, and is anything stuck.
 * How things stand now, each element opening the records behind it. What needs
 * doing is one line of links at the top.
 */
export async function ManagerHome({ db, period }: { db: Database; period?: string }) {
  const { locale, t: words } = await getI18n();
  const t = withNames(words, stageNames(db.settings.jobCard));
  const currency = db.settings.baseCurrency;
  const now = today();
  const months = (period && period in PERIODS ? period : "3") as keyof typeof PERIODS;

  const [arrivals, log] = await Promise.all([jobArrivals(), listAudit({ limit: ACTIVITY_SHOWN })]);
  const flow = moneyFlow(db, addMonths(startOfMonth(now), 1 - PERIODS[months]), now);
  const repairs = repairsNow(db, arrivals, now);

  const userName = (id: string | null) => db.users.find((u) => u.id === id)?.name ?? null;
  const customerName = (id: string) => db.customers.find((c) => c.id === id)?.name ?? "—";

  const reminders = [
    { n: overdueInvoices(db).length, label: t("mgr.r.overdue"), href: "/invoices?status=overdue", dot: "bg-danger" },
    {
      n: lowStock(db.items, buildStockIndex(db.stockMoves)).length,
      label: t("home.toReorder"),
      href: "/inventory?low=1",
      dot: "bg-warn",
    },
    {
      n: db.serviceJobs.filter((j) => j.status === "done").length,
      label: t("home.jobsReady"),
      href: "/service",
      dot: "bg-success",
    },
    {
      n: db.salesInvoices.filter((i) => i.status === "draft").length,
      label: t("home.draftInvoices"),
      href: "/invoices?status=draft",
      dot: "bg-info",
    },
    {
      n: db.purchaseOrders.filter((p) => p.status === "ordered" || p.status === "partial").length,
      label: t("dash.pendingPurchases"),
      href: "/purchases",
      dot: "bg-info",
    },
  ];

  return (
    <div className="grid gap-5 lg:gap-6">
      <Reminders rows={reminders} />

      {/* A desktop has these under "New" in the sidebar. */}
      <div className="grid grid-cols-4 gap-1 lg:hidden">
        <QuickAction href="/invoices/new" label={t("home.invoice")} tone="info" icon={<IconDocument size={22} />} />
        <QuickAction href="/accounting/expenses?new=expense" label={t("home.expense")} tone="danger" icon={<IconReceipt size={22} />} />
        <QuickAction href="/service?new=job" label={t("home.job")} tone="warn" icon={<IconWrench size={22} />} />
        <QuickAction href="/inventory" label={t("nav.stock")} tone="success" icon={<IconLayers size={22} />} />
      </div>

      <FlowPanel
        flow={flow}
        currency={currency}
        action={
          <PeriodToggle
            param="period"
            value={months}
            ariaLabel={t("mgr.flow")}
            options={[
              { value: "1", label: t("mgr.period.1") },
              { value: "3", label: t("mgr.period.3") },
              { value: "12", label: t("dash.months12") },
            ]}
          />
        }
      />

      <MetricTabs metrics={moneyMetrics(db, 12, now)} currency={currency} />

      <div className="grid lg:grid-cols-[minmax(0,1fr)_340px] gap-5 lg:gap-6 items-start">
        <div className="min-w-0 grid gap-5 lg:gap-6">
          <StagePanel open={repairs.open} stages={repairs.stages} currency={currency} />
          <StuckPanel
            total={repairs.stuck.length}
            rows={repairs.stuck.slice(0, STUCK_SHOWN).map(({ job, days, limit }) => ({
              id: job.id,
              name: job.machineLabel || job.reportedFault || job.number,
              customer: customerName(job.customerId),
              status: job.status,
              days,
              limit,
              technician: userName(job.technicianId),
            }))}
          />
        </div>
        <div className="min-w-0 grid gap-5 lg:gap-6">
          <TeamPanel
            rows={repairs.team.map((r) => ({ ...r, id: r.userId, name: userName(r.userId) }))}
          />
          <ActivityPanel days={byDay(log, db, currency, locale, t)} />
        </div>
      </div>
    </div>
  );
}

/** Where a record of each kind is opened. */
const PLACE: Record<string, (id: string) => string> = {
  settings: () => "/settings",
  users: () => "/settings/users",
  categories: () => "/categories",
  items: () => "/products",
  warehouses: () => "/settings/warehouses",
  customers: () => "/customers",
  suppliers: () => "/suppliers",
  quotes: (id) => `/quotes/${id}`,
  purchaseOrders: (id) => `/purchases/${id}`,
  salesInvoices: (id) => `/invoices/${id}`,
  payments: () => "/accounting/payments",
  expenses: () => "/accounting/expenses",
  serviceJobs: (id) => `/service/${id}`,
};

const LISTED: Record<string, string> = {
  quotes: "/quotes",
  purchaseOrders: "/purchases",
  salesInvoices: "/invoices",
  serviceJobs: "/service",
};

/** The log as sentences, under the day each thing happened. */
function byDay(
  log: AuditRow[],
  db: Database,
  currency: CurrencyCode,
  locale: string,
  t: (key: MessageKey, vars?: Record<string, string | number>) => string,
): { day: string; rows: ActivityRow[] }[] {
  const zone = "Asia/Damascus";
  const dayOf = (at: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date(at));
  const todayHere = dayOf(new Date().toISOString());
  const days: { day: string; rows: ActivityRow[] }[] = [];

  for (const r of log) {
    const iso = dayOf(r.at);
    const day =
      iso === todayHere
        ? t("service.today")
        : iso === addDays(todayHere, -1)
          ? t("mgr.yesterday")
          : formatDate(iso, locale);
    let group = days[days.length - 1];
    if (group?.day !== day) days.push((group = { day, rows: [] }));

    const kind = t(`audit.c.${r.collection}` as MessageKey);
    // Mid-sentence in English, and first in Turkish, where it keeps its capital.
    const what = locale === "en" ? kind.toLowerCase() : kind;
    const stage = r.action === "update" && r.collection === "serviceJobs" ? r.after?.status : undefined;
    const amount = r.after?.amount ?? r.before?.amount;
    const money = r.action === "update" ? undefined : amount;
    const used = (r.after?.currency ?? r.before?.currency ?? currency) as CurrencyCode;

    group.rows.push({
      id: r.id,
      who: r.actorName || t("audit.system"),
      what:
        typeof stage === "string"
          ? t("mgr.act.moved", { what, stage: t(serviceKey(stage as Parameters<typeof serviceKey>[0])) })
          : t(`mgr.act.${r.action}`, { what }),
      // Payments have no name of their own: their label is only an id.
      target: r.label && r.label !== r.recordId && r.collection !== "settings" ? r.label : undefined,
      amount: typeof money === "number" ? formatMoneyWhole(money, used, locale) : undefined,
      time: new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", minute: "2-digit" }).format(new Date(r.at)),
      href:
        r.action === "delete" && LISTED[r.collection]
          ? LISTED[r.collection]
          : (PLACE[r.collection]?.(r.recordId) ?? "/settings/activity"),
    });
  }
  return days;
}
