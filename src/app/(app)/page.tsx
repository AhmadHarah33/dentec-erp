import Link from "next/link";
import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { requireMember } from "@/lib/auth/server";
import { can, dashboardFocus, seesCost, type Area, type Level } from "@/lib/permissions";
import { buildStockIndex, lowStock, stockValue } from "@/lib/stock";
import {
  invoiceOutstanding,
  invoiceTotalBase,
  isLive,
  overdueInvoices,
  openServiceJobs,
  paymentBase,
  salesByItem,
  salesByMonth,
  totalReceivables,
} from "@/lib/queries";
import { formatMoney, formatNumber } from "@/lib/money";
import {
  daysBetween,
  daysOverdue,
  formatDateLong,
  formatMonth,
  formatMonthTick,
  isInMonth,
  lastMonths,
  today,
} from "@/lib/dates";
import { PageHeader, EmptyState } from "@/components/ui/page";
import { Avatar, Badge, LinkButton, Num } from "@/components/ui/primitives";
import {
  FigureRow,
  HomeSection,
  PeriodToggle,
  QuickAction,
  RankedList,
  WaitingRow,
} from "@/components/ui/dashboard";
import { TrendBars } from "@/components/ui/dashboard-chart";
import {
  IconCart,
  IconDocument,
  IconLayers,
  IconReceipt,
  IconUsers,
  IconWrench,
} from "@/components/ui/icons";
import { SERVICE_TONE, serviceKey } from "@/lib/labels";
import { SetupChecklist } from "@/components/app/setup-checklist";
import { countedPhrase, type CountedNoun } from "@/lib/plural";

/**
 * The home page is a queue, not a report.
 *
 * Top to bottom: the few things this person records all day, the single most
 * pressing record with the button that clears it, then counts of what else is
 * waiting, each one opening exactly those rows. How the month is going sits to
 * the side on a desktop and below on a phone, because that is never the
 * question you open the app to answer.
 *
 * What leads depends on the person's role (`dashboardFocus`): money for the
 * owner and the accountant, the workshop for a technician. What each role may
 * open is enforced by the pages and actions themselves; this page only offers
 * what the role can do.
 */
export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; denied?: string }>;
}) {
  const { locale, t } = await getI18n();
  const member = await requireMember();
  const role = dashboardFocus(member.role);
  const allowed = (area: Area, level: Level) => can(member.role, area, level);
  const db = await snapshot();
  const { baseCurrency } = db.settings;
  const { period, denied } = await searchParams;
  const trendMonths = period === "6" ? 6 : 12;

  const money = (n: number) => formatMoney(n, baseCurrency, locale);
  const count = (n: number) => formatNumber(n, locale, 0);

  const index = buildStockIndex(db.stockMoves);
  const months = lastMonths(12);
  const thisMonth = months[months.length - 1];
  const prevMonth = months[months.length - 2];
  const now = today();

  /* ---- Attention -------------------------------------------------- */

  const overdue = overdueInvoices(db);
  const oldestOverdue = overdue.length > 0 ? daysOverdue(overdue[0].dueDate) : 0;

  const low = lowStock(db.items, index);
  const outOfStock = low.filter((r) => r.health === "out").length;

  const jobs = openServiceJobs(db.serviceJobs);
  const awaitingParts = jobs.filter((j) => j.status === "awaiting_parts").length;
  const deliveredThisMonth = db.serviceJobs.filter(
    (j) => j.status === "delivered" && isInMonth(j.date, thisMonth),
  ).length;

  const pendingPOs = db.purchaseOrders.filter(
    (p) => p.status === "ordered" || p.status === "partial",
  );
  const readyJobs = jobs.filter((j) => j.status === "done").length;
  const drafts = db.salesInvoices.filter((i) => i.status === "draft").length;

  /* ---- Money ------------------------------------------------------ */

  const live = db.salesInvoices.filter(isLive);
  const monthInvoices = live.filter((i) => isInMonth(i.date, thisMonth));
  const monthSales = monthInvoices.reduce((s, i) => s + invoiceTotalBase(i), 0);
  // Month-to-date against the same days of last month. Comparing a month
  // three days old against a whole one reads as a collapse every morning.
  const dayOfMonth = Number(now.slice(8, 10));
  const prevSales = live
    .filter((i) => isInMonth(i.date, prevMonth) && Number(i.date.slice(8, 10)) <= dayOfMonth)
    .reduce((s, i) => s + invoiceTotalBase(i), 0);
  const delta = prevSales > 0 ? ((monthSales - prevSales) / prevSales) * 100 : undefined;

  const collected = db.payments
    .filter((p) => p.direction === "in" && isInMonth(p.date, thisMonth))
    .reduce((s, p) => s + paymentBase(p), 0);

  const receivables = totalReceivables(db);
  const trend = salesByMonth(db.salesInvoices, trendMonths);
  const top = salesByItem(db).slice(0, 5);

  /** A counted phrase, digits and noun — see `src/lib/plural.ts`. */
  const counted = (noun: CountedNoun, n: number) => ({
    d: countedPhrase(locale, noun, n),
  });

  const itemName = (item: { nameAr: string; nameTr: string }) =>
    locale === "tr" && item.nameTr ? item.nameTr : item.nameAr;
  const customerName = (id: string) => db.customers.find((c) => c.id === id)?.name ?? "—";

  /* ---- What this role leads with ---------------------------------- */

  const showMoney = role !== "service" && allowed("invoices", "view");
  const lateInvoice = showMoney ? overdue[0] : undefined;

  // A technician's own work first; anyone else sees the job that waited longest.
  const mine = jobs.filter((j) => j.technicianId === member.user.id);
  const workable = (role === "service" && mine.length > 0 ? mine : jobs)
    .filter((j) => j.status !== "done")
    .sort((a, b) =>
      a.status === b.status || (a.status !== "in_progress" && b.status !== "in_progress")
        ? a.date.localeCompare(b.date)
        : a.status === "in_progress"
          ? -1
          : 1,
    );
  const leadJob = lateInvoice ? undefined : workable[0];
  const canWork = allowed("service", "edit");

  const waiting = [
    overdue.length > 1 &&
      showMoney && {
        n: overdue.length,
        label: t("dash.overdueInvoices"),
        action: t("action.view"),
        href: "/invoices?status=overdue",
        tone: "danger" as const,
      },
    low.length > 0 && {
      n: low.length,
      label: t("home.toReorder"),
      action: allowed("purchasing", "edit") ? t("home.order") : t("action.view"),
      href: "/inventory?low=1",
      tone: outOfStock > 0 ? ("danger" as const) : ("warn" as const),
    },
    awaitingParts > 0 && {
      n: awaitingParts,
      label: t("home.jobsAwaitingParts"),
      action: t("action.view"),
      href: "/service",
      tone: "warn" as const,
    },
    readyJobs > 0 && {
      n: readyJobs,
      label: t("home.jobsReady"),
      action: canWork ? t("home.deliver") : t("action.view"),
      href: "/service",
      tone: "ink" as const,
    },
    drafts > 0 &&
      showMoney && {
        n: drafts,
        label: t("home.draftInvoices"),
        action: t("home.review"),
        href: "/invoices?status=draft",
        tone: "ink" as const,
      },
    pendingPOs.length > 0 &&
      allowed("purchasing", "view") && {
        n: pendingPOs.length,
        label: t("dash.pendingPurchases"),
        action: t("action.view"),
        href: "/purchases",
        tone: "ink" as const,
      },
  ].filter((x) => x !== false);

  const actions = [
    allowed("invoices", "limited") && {
      href: "/invoices/new",
      label: t("home.invoice"),
      icon: <IconDocument size={24} />,
    },
    allowed("finance", "edit") && {
      href: "/accounting?new=expense",
      label: t("home.expense"),
      icon: <IconReceipt size={24} />,
    },
    canWork && {
      href: "/service?new=job",
      label: t("home.job"),
      icon: <IconWrench size={24} />,
    },
    allowed("purchasing", "edit") &&
      !canWork && {
        href: "/purchases/new",
        label: t("dash.newPurchase"),
        icon: <IconCart size={24} />,
      },
    { href: "/inventory", label: t("nav.stock"), icon: <IconLayers size={24} /> },
    { href: "/customers", label: t("nav.customers"), icon: <IconUsers size={24} /> },
  ]
    .filter((x) => x !== false)
    .slice(0, 4);

  const card =
    "border border-line rounded-lg shadow-card p-4 lg:p-5 lg:flex lg:items-center lg:justify-between lg:gap-8";
  const cardActions = "flex gap-2 mt-3.5 [&>*]:flex-1 lg:mt-0 lg:shrink-0 lg:[&>*]:flex-none";

  return (
    <>
      <PageHeader
        title={`${t("dash.greeting")}${locale === "ar" ? "،" : ","} ${member.user.name.split(" ")[0]}`}
        subtitle={formatDateLong(now, locale)}
      />

      {denied && (
        <p role="status" className="text-xs text-warn bg-warn-soft rounded-sm px-4 py-3 mb-6">
          {t("auth.denied")}
        </p>
      )}

      {member.role === "owner" && <SetupChecklist db={db} t={t} />}

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_330px] gap-x-14 gap-y-8 items-start">
        <div className="min-w-0 flex flex-col gap-8">
          <div className="grid grid-cols-4 gap-1 lg:flex lg:flex-wrap lg:gap-2">
            {actions.map((a) => (
              <QuickAction key={a.href} {...a} />
            ))}
          </div>

          {lateInvoice && (
            <section className={card} aria-label={t("home.mostImportant")}>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-2xs text-muted">
                  <Badge tone="danger">{t("dash.daysLate", counted("day", oldestOverdue))}</Badge>
                  {t("home.mostImportant")}
                </div>
                <h2 className="mt-2 text-xl font-semibold text-balance">
                  <bdi>{customerName(lateInvoice.customerId)}</bdi>{" "}
                  {t("home.owes")} <Num>{money(invoiceOutstanding(lateInvoice, db.payments))}</Num>
                </h2>
                <p className="text-2xs text-muted mt-0.5">
                  {t("home.invoice")} <Num>{lateInvoice.number}</Num>
                </p>
              </div>
              <div className={cardActions}>
                {allowed("finance", "edit") && (
                  <LinkButton href={`/invoices/${lateInvoice.id}?new=payment`} variant="primary">
                    {t("action.recordPayment")}
                  </LinkButton>
                )}
                <LinkButton href={"/invoices/" + lateInvoice.id}>{t("home.openInvoice")}</LinkButton>
              </div>
            </section>
          )}

          {leadJob && (
            <section className={card} aria-label={t("home.mostImportant")}>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-2xs text-muted">
                  <Badge tone={SERVICE_TONE[leadJob.status]}>{t(serviceKey(leadJob.status))}</Badge>
                  {t("service.daysOpen", counted("day", daysBetween(leadJob.date, now)))}
                </div>
                <h2 className="mt-2 text-xl font-semibold text-balance">
                  {leadJob.machineLabel || leadJob.reportedFault || customerName(leadJob.customerId)}
                </h2>
                <p className="text-2xs text-muted mt-0.5">
                  <bdi>{customerName(leadJob.customerId)}</bdi>
                </p>
                {leadJob.machineLabel && leadJob.reportedFault && <p className="text-xs mt-2">{leadJob.reportedFault}</p>}
              </div>
              <div className={cardActions}>
                <LinkButton href={"/service/" + leadJob.id} variant="primary">
                  {t("home.openJob")}
                </LinkButton>
              </div>
            </section>
          )}

          <div className="grid grid-cols-1 2xl:grid-cols-2 gap-x-14 gap-y-8 items-start">
            <HomeSection title={t("home.waiting")}>
              {waiting.length === 0 ? (
                <EmptyState compact title={t("dash.allClear")} hint={t("dash.allClearHint")} />
              ) : (
                <ul>
                  {waiting.map((w) => (
                    <WaitingRow key={w.label} {...w} />
                  ))}
                </ul>
              )}
            </HomeSection>

            {showMoney && (
              <HomeSection
                title={t("dash.salesTrend")}
                action={
                  <PeriodToggle
                    param="period"
                    value={trendMonths === 6 ? "6" : "12"}
                    ariaLabel={t("dash.salesTrend")}
                    options={[
                      { value: "6", label: t("dash.months6") },
                      { value: "12", label: t("dash.months12") },
                    ]}
                  />
                }
              >
                <div className="pt-6">
                  <TrendBars
                    points={trend.map((p) => ({
                      label: formatMonth(p.month, locale),
                      tick: formatMonthTick(p.month, locale),
                      value: p.sales,
                      meta: t("dash.fromInvoices", counted("invoice", p.count)),
                      highlight: p.month === thisMonth,
                    }))}
                    currency={baseCurrency}
                    locale={locale}
                  />
                </div>
              </HomeSection>
            )}

            {!showMoney && jobs.length > 0 && (
              <HomeSection title={t("dash.openJobs")} href="/service" linkLabel={t("dash.viewAll")}>
                <ul>
                  {workable.slice(0, 6).map((job) => (
                    <li key={job.id}>
                      <Link
                        href={"/service/" + job.id}
                        className="flex items-center gap-3 min-h-16 py-2 hairline-b hover:bg-sunken transition-colors"
                      >
                        <Avatar name={customerName(job.customerId)} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-xs font-medium truncate">
                            {job.machineLabel || job.reportedFault || customerName(job.customerId)}
                          </span>
                          <span className="block text-2xs text-muted truncate">
                            {customerName(job.customerId)}
                          </span>
                        </span>
                        <Badge tone={SERVICE_TONE[job.status]}>{t(serviceKey(job.status))}</Badge>
                      </Link>
                    </li>
                  ))}
                </ul>
              </HomeSection>
            )}
          </div>
        </div>

        <div className="min-w-0 flex flex-col gap-8">
          {showMoney ? (
            <>
              <HomeSection
                title={t("home.thisMonth")}
                href={allowed("finance", "view") ? "/accounting" : undefined}
                linkLabel={t("nav.accounting")}
              >
                <FigureRow
                  label={t("nav.sales")}
                  value={money(monthSales)}
                  delta={monthSales > 0 ? delta : undefined}
                  meta={monthSales > 0 && delta !== undefined ? t("dash.vsSamePeriod") : undefined}
                />
                <FigureRow label={t("home.collected")} value={money(collected)} />
                <FigureRow label={t("home.owedByCustomers")} value={money(receivables)} />
                {seesCost(member.role) && (
                  <FigureRow
                    label={t("dash.stockValue")}
                    value={money(stockValue(db.items, index))}
                    meta={t("dash.atStandardCost")}
                  />
                )}
              </HomeSection>
              {top.length > 0 && (
                <HomeSection title={t("dash.topItems")}>
                  <div className="pt-3">
                    <RankedList
                      points={top.map((r) => ({
                        label: r.item ? itemName(r.item) : "—",
                        value: r.revenue,
                      }))}
                      currency={baseCurrency}
                      locale={locale}
                    />
                  </div>
                </HomeSection>
              )}
            </>
          ) : (
            <>
              <HomeSection title={t("home.thisMonth")}>
                <FigureRow label={t("home.jobsDelivered")} value={count(deliveredThisMonth)} />
                <FigureRow label={t("dash.openJobs")} value={count(jobs.length)} />
              </HomeSection>
              {low.length > 0 && (
                <HomeSection
                  title={t("dash.belowMinimum")}
                  href="/inventory?low=1"
                  linkLabel={t("dash.viewAll")}
                >
                  {low.slice(0, 5).map((row) => (
                    <FigureRow
                      key={row.item.id}
                      label={itemName(row.item)}
                      value={count(row.qty)}
                      tone={row.health === "out" ? "danger" : "warn"}
                    />
                  ))}
                </HomeSection>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
