"use client";

/**
 * The manager's dashboard. The layouts are ported from Dashboardblocks
 * (dashboardblocks.com): flow-03, breakdown-01, stat-group-03, pipeline-02,
 * pipeline-03, team-02 and activity-feed-01, rebuilt on this app's colours,
 * text sizes and right-to-left layout, without their chart library.
 *
 * MIT License, Copyright (c) 2025 dashboardblocks
 */

import Link from "next/link";
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import type { CurrencyCode, ServiceStatus } from "@/lib/data/types";
import type { Metric, MetricKey, MoneyFlow, OpenStage, SourceKey, UseKey } from "@/lib/manager";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/i18n/context";
import { formatMonth, formatMonthTick } from "@/lib/dates";
import { formatMoneyWhole, formatNumber, formatNumberCompact } from "@/lib/money";
import { countedPhrase } from "@/lib/plural";
import { serviceKey } from "@/lib/labels";
import { cn } from "@/lib/cn";
import { Avatar, Num } from "@/components/ui/primitives";
import { EmptyState } from "@/components/ui/page";
import { IconCheck } from "@/components/ui/icons";
import { StatusPill, stageFill } from "./status-pill";

/** One element of the dashboard: a title, what it shows, then a line. */
export function Panel({
  title,
  hint,
  action,
  children,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="min-w-0 border border-line rounded-lg shadow-card p-4 lg:p-5">
      <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 pb-4 hairline-b">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          {hint && <p className="text-2xs text-muted mt-0.5">{hint}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

/** Nothing to do here, which is good news and says so. */
export function AllGood({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="flex items-center gap-3 pt-4">
      <span aria-hidden="true" className="grid place-items-center size-9 rounded-full bg-success-soft text-success">
        <IconCheck size={18} />
      </span>
      <p className="text-xs font-medium">
        {title}
        {hint && <span className="block text-2xs font-normal text-muted">{hint}</span>}
      </p>
    </div>
  );
}

export const PANEL_LINK =
  "text-2xs text-muted hover:text-ink h-11 md:h-9 -my-1 inline-flex items-center transition-colors";

/* ------------------------------------------------------------------ */
/* Money flow                                                          */
/* ------------------------------------------------------------------ */

const shareOf = (v: number, total: number, locale: string) => {
  const n = formatNumber((v / total) * 100, locale, v / total < 0.01 ? 1 : 0);
  return locale === "tr" ? `%${n}` : `${n}%`;
};

export interface SplitRow {
  key: string;
  label: string;
  value: number;
  href: string;
  /** Background class of its part of the bar. */
  fill: string;
}

/** One total as a bar in parts, and the parts by name under it. */
export function SplitList({ rows, currency }: { rows: SplitRow[]; currency: CurrencyCode }) {
  const { locale } = useLocale();
  const total = rows.reduce((s, r) => s + r.value, 0);
  return (
    <>
      <div aria-hidden="true" className="flex gap-0.5 h-3 rounded-full overflow-hidden">
        {rows.map((r) => (
          <span key={r.key} className={cn("min-w-1", r.fill)} style={{ flexGrow: r.value, flexBasis: 0 }} />
        ))}
      </div>
      <ul className="mt-1.5">
        {rows.map((r) => (
          <li key={r.key}>
            <Link
              href={r.href}
              className="flex items-center gap-2.5 min-h-11 text-xs hover:bg-sunken active:bg-sunken transition-colors"
            >
              <span aria-hidden="true" className={cn("size-2.5 rounded-full shrink-0", r.fill)} />
              <span className="flex-1 min-w-0">{r.label}</span>
              <Num className="font-semibold">{formatMoneyWhole(r.value, currency, locale)}</Num>
              <Num className="w-10 text-2xs text-muted text-end">{shareOf(r.value, total, locale)}</Num>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

/** What needs doing, as one line of links. */
export function Reminders({ rows }: { rows: { n: number; label: string; href: string; dot: string }[] }) {
  const { t } = useLocale();
  const some = rows.filter((r) => r.n > 0);
  if (some.length === 0) return null;
  return (
    <ul
      aria-label={t("mgr.reminders")}
      className="flex gap-2 md:flex-wrap max-md:-mx-4 max-md:px-4 max-md:overflow-x-auto [scrollbar-width:none]"
    >
      {some.map((r) => (
        <li key={r.href + r.label}>
          <Link
            href={r.href}
            className="inline-flex items-center gap-2 whitespace-nowrap h-11 md:h-9 px-3 rounded-btn border border-line text-2xs hover:bg-sunken active:bg-sunken transition-colors"
          >
            <span aria-hidden="true" className={cn("size-2 rounded-full", r.dot)} />
            {r.label}
            <Num className="font-semibold">{r.n}</Num>
          </Link>
        </li>
      ))}
    </ul>
  );
}

type Node = { key: string; label: string; value: number; href: string; fill: string; band: string };

const SOURCE: Record<SourceKey, { href: string; fill: string; band: string }> = {
  machines: { href: "/invoices", fill: "bg-accent", band: "fill-accent" },
  parts: { href: "/invoices", fill: "bg-accent/70", band: "fill-accent/70" },
  repairs: { href: "/service", fill: "bg-progress", band: "fill-progress" },
  other: { href: "/invoices", fill: "bg-faint", band: "fill-faint" },
  loss: { href: "/reports", fill: "bg-danger", band: "fill-danger" },
};

function lookOf(key: UseKey): { label: MessageKey; href: string; fill: string; band: string } {
  if (key === "profit") return { label: "mgr.profit", href: "/reports", fill: "bg-success", band: "fill-success" };
  const cost = { fill: "bg-warn/70", band: "fill-warn/70" };
  if (key === "goods") return { label: "mgr.use.goods", href: "/purchases", ...cost };
  if (key === "tax") return { label: "mgr.use.tax", href: "/invoices", fill: "bg-faint", band: "fill-faint" };
  return {
    label: key === "expense.other" ? "mgr.use.otherExpenses" : key,
    href: "/accounting/expenses",
    ...cost,
  };
}

/** How thick all the money together is drawn. */
const TRUNK = 190;
/** A name and an amount need this much height beside even the thinnest band. */
const SLOT = 46;
const GAP = 6;

const slot = (v: number, scale: number) => Math.max(v * scale, SLOT);
const sideHeight = (values: number[], scale: number) =>
  values.reduce((s, v) => s + slot(v, scale), GAP * (values.length - 1));

/** Heights in proportion, with room beside each one for its text. */
function stack(values: number[], scale: number, height: number) {
  let top = (height - sideHeight(values, scale)) / 2;
  return values.map((v) => {
    const h = Math.max(v * scale, 2);
    const mid = top + slot(v, scale) / 2;
    top += slot(v, scale) + GAP;
    return { y: mid - h / 2, h, mid };
  });
}

export function FlowPanel({
  flow,
  currency,
  action,
}: {
  flow: MoneyFlow;
  currency: CurrencyCode;
  action?: ReactNode;
}) {
  const { t, locale } = useLocale();
  const [hover, setHover] = useState<string | null>(null);
  const money = (n: number) => formatMoneyWhole(n, currency, locale);
  const total = flow.sources.reduce((s, x) => s + x.value, 0);
  const share = (v: number) => shareOf(v, total, locale);

  const left: Node[] = flow.sources.map((s) => ({ ...s, ...SOURCE[s.key], label: t(`mgr.src.${s.key}`) }));
  const right: Node[] = flow.uses.map((u) => {
    const look = lookOf(u.key);
    return { ...u, ...look, label: t(look.label) };
  });

  const scale = TRUNK / Math.max(total, 0.01);
  const ins = left.map((n) => n.value);
  const outs = right.map((n) => n.value);
  const height = Math.max(TRUNK, sideHeight(ins, scale), sideHeight(outs, scale));
  const from = stack(ins, scale, height);
  const to = stack(outs, scale, height);
  const trunkTop = (height - TRUNK) / 2;

  /** A band between an outer node and the trunk; x runs 0 to 100 on each side. */
  const bands = (nodes: Node[], at: ReturnType<typeof stack>, outer: number, inner: number) => {
    let offset = trunkTop;
    return nodes.map((n, i) => {
      const { y, h } = at[i];
      const top = offset;
      const thick = n.value * scale;
      offset += thick;
      const mid = (outer + inner) / 2;
      return (
        <path
          key={n.key}
          d={`M${outer} ${y}C${mid} ${y} ${mid} ${top} ${inner} ${top}V${top + thick}C${mid} ${top + thick} ${mid} ${y + h} ${outer} ${y + h}Z`}
          onPointerEnter={() => setHover(n.key)}
          onPointerLeave={() => setHover(null)}
          className={cn(n.band, "transition-opacity duration-[var(--dur-swift)]")}
          opacity={hover === null ? 0.3 : hover === n.key ? 0.6 : 0.12}
        />
      );
    });
  };

  const names = (nodes: Node[], at: ReturnType<typeof stack>, end: boolean) => (
    <ul className="relative" style={{ height }}>
      {nodes.map((n, i) => (
        <li key={n.key} className="absolute inset-x-0 -translate-y-1/2" style={{ top: at[i].mid }}>
          <Link
            href={n.href}
            onPointerEnter={() => setHover(n.key)}
            onPointerLeave={() => setHover(null)}
            className={cn(
              "flex flex-col justify-center min-h-11 px-2 rounded-sm leading-tight hover:bg-sunken transition-[background-color,opacity]",
              end ? "items-start" : "items-end text-end",
              hover !== null && hover !== n.key && "opacity-50",
            )}
          >
            <span className="text-2xs text-muted">{n.label}</span>
            <span className="text-xs font-semibold">
              <Num>{money(n.value)}</Num> <Num className="text-2xs font-normal text-muted">{share(n.value)}</Num>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );

  const nodes = (all: Node[], at: ReturnType<typeof stack>, side: string) =>
    all.map((n, i) => (
      <span
        key={n.key}
        aria-hidden="true"
        className={cn("absolute w-2 rounded-xs", side, n.fill)}
        style={{ top: at[i].y, height: at[i].h }}
      />
    ));

  const loss = flow.profit < 0;

  return (
    <Panel title={t("mgr.flow")} hint={t("mgr.flowHint")} action={action}>
      {total === 0 ? (
        <EmptyState compact title={t("mgr.flowEmpty")} />
      ) : (
        <>
          <dl className="grid grid-cols-2 md:flex md:items-end gap-x-12 gap-y-4 pt-4">
            <div className="col-span-2">
              <dt className="text-2xs text-muted">{t(loss ? "mgr.loss" : "mgr.profit")}</dt>
              <dd className={cn("text-lg font-semibold leading-tight", loss ? "text-danger" : "text-success")}>
                <Num>{money(Math.abs(flow.profit))}</Num>
              </dd>
            </div>
            <div>
              <dt className="text-2xs text-muted">{t("mgr.sold")}</dt>
              <dd className="text-xl leading-tight">
                <Num>{money(flow.sales)}</Num>
              </dd>
            </div>
            <div>
              <dt className="text-2xs text-muted">{t("mgr.spent")}</dt>
              <dd className="text-xl leading-tight">
                <Num>{money(flow.spent)}</Num>
              </dd>
            </div>
          </dl>

          <div className="hidden md:grid grid-cols-[11rem_minmax(0,1fr)_12rem] mt-6">
            {names(left, from, false)}
            <div className="relative" style={{ height }}>
              {/* Drawn left to right, turned round for Arabic: money still runs the way you read. */}
              <svg
                viewBox={`0 0 100 ${height}`}
                preserveAspectRatio="none"
                aria-hidden="true"
                className="absolute inset-0 size-full px-2 rtl:-scale-x-100"
              >
                {bands(left, from, 0, 50)}
                {bands(right, to, 100, 50)}
              </svg>
              {nodes(left, from, "start-0")}
              {nodes(right, to, "end-0")}
              <span
                aria-hidden="true"
                className="absolute start-1/2 -ms-1 w-2 rounded-xs bg-ink"
                style={{ top: trunkTop, height: TRUNK }}
              />
            </div>
            {names(right, to, true)}
          </div>

          <div className="md:hidden grid gap-5 mt-5">
            <div>
              <h3 className="text-2xs text-muted mb-2">{t("mgr.in")}</h3>
              <SplitList rows={left} currency={currency} />
            </div>
            <div>
              <h3 className="text-2xs text-muted mb-2">{t("mgr.out")}</h3>
              <SplitList rows={right} currency={currency} />
            </div>
          </div>
          <p className="text-2xs text-faint mt-4">{t("mgr.flowNote")}</p>
        </>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Four figures, one chart                                             */
/* ------------------------------------------------------------------ */

const METRIC: Record<MetricKey, { label: MessageKey; vs: MessageKey; goodUp: boolean; href: string; link: MessageKey }> = {
  sales: { label: "mgr.m.sales", vs: "mgr.vsDays", goodUp: true, href: "/invoices", link: "nav.sales" },
  collected: { label: "mgr.m.collected", vs: "mgr.vsDays", goodUp: true, href: "/accounting/payments", link: "nav.accounting" },
  owedToUs: { label: "mgr.m.owedToUs", vs: "mgr.vsEnd", goodUp: false, href: "/customers", link: "nav.customers" },
  weOwe: { label: "mgr.m.weOwe", vs: "mgr.vsEnd", goodUp: false, href: "/suppliers", link: "nav.suppliers" },
};

export function MetricTabs({ metrics, currency }: { metrics: Metric[]; currency: CurrencyCode }) {
  const { t, locale } = useLocale();
  const id = useId();
  const [active, setActive] = useState(0);
  const metric = metrics[active];
  const look = METRIC[metric.key];

  function onKey(e: KeyboardEvent<HTMLElement>) {
    const forward = locale === "ar" ? "ArrowLeft" : "ArrowRight";
    const back = locale === "ar" ? "ArrowRight" : "ArrowLeft";
    if (e.key !== forward && e.key !== back) return;
    e.preventDefault();
    const next = (active + (e.key === forward ? 1 : metrics.length - 1)) % metrics.length;
    setActive(next);
    document.getElementById(`${id}-${next}`)?.focus();
  }

  return (
    <Panel
      title={t("mgr.metrics")}
      hint={t("dash.lastMonths")}
      action={
        <Link href={look.href} className={PANEL_LINK}>
          {t(look.link)}
        </Link>
      }
    >
      <div role="tablist" aria-label={t("mgr.metrics")} onKeyDown={onKey} className="grid grid-cols-2 lg:grid-cols-4 gap-x-6">
        {metrics.map((m, i) => {
          const { label, vs, goodUp } = METRIC[m.key];
          const flat = m.change !== undefined && Math.abs(m.change) < 0.5;
          const up = (m.change ?? 0) > 0;
          return (
            <button
              key={m.key}
              id={`${id}-${i}`}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-controls={`${id}-panel`}
              tabIndex={i === active ? 0 : -1}
              onClick={() => setActive(i)}
              className={cn(
                "min-w-0 flex flex-col items-start text-start pt-4 pb-3 border-b-2 transition-colors duration-[var(--dur-swift)]",
                i === active ? "border-accent" : "border-line hover:border-line-strong",
              )}
            >
              <span className={cn("text-2xs", i === active ? "text-ink font-medium" : "text-muted")}>{t(label)}</span>
              <Num className="text-xl lg:text-2xl leading-tight font-medium tracking-tight mt-1">
                {formatMoneyWhole(m.value, currency, locale)}
              </Num>
              <span className="text-2xs text-muted mt-1">
                {m.change === undefined ? (
                  t("mgr.noCompare")
                ) : flat ? (
                  t("mgr.same")
                ) : (
                  <>
                    <span className={cn("font-semibold", up === goodUp ? "text-success" : "text-danger")}>
                      {t(up ? "home.ahead" : "home.behind", { p: formatNumber(Math.abs(m.change), locale, 0) })}
                    </span>{" "}
                    {t(vs)}
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${active}`} className="pt-6">
        <MonthLine key={metric.key} metric={metric} label={t(look.label)} currency={currency} />
      </div>
    </Panel>
  );
}

/** A year by month. Left to right in Arabic too, like the app's other charts. */
function MonthLine({ metric, label, currency }: { metric: Metric; label: string; currency: CurrencyCode }) {
  const { locale } = useLocale();
  const fade = useId();
  const [hover, setHover] = useState<number | null>(null);
  const points = metric.months;
  const last = points.length - 1;
  const money = (n: number) => formatMoneyWhole(n, currency, locale);

  // A round top line, so the three marks on the axis are readable numbers.
  const peak = Math.max(...points.map((p) => p.value), 1);
  const unit = 10 ** Math.floor(Math.log10(peak));
  const max = [1, 2, 3, 4, 5, 6, 8, 10].find((n) => n * unit >= peak)! * unit;
  const x = (i: number) => (i / last) * 100;
  const y = (v: number) => 100 - (v / max) * 100;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(p.value).toFixed(2)}`).join("");
  const at = hover ?? last;

  return (
    <div dir="ltr" className="grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-2 select-none">
      <div aria-hidden="true" className="relative h-52">
        {[max, max / 2, 0].map((v) => (
          <span key={v} className="absolute end-0 -translate-y-1/2 text-2xs text-faint num" style={{ top: `${y(v)}%` }}>
            {formatNumberCompact(v, locale === "ar" ? "en" : locale)}
          </span>
        ))}
      </div>
      <div
        role="img"
        aria-label={`${label}. ${points.map((p) => `${formatMonth(p.month, locale)}: ${money(p.value)}`).join(". ")}`}
        className="relative h-52 me-2 touch-pan-y"
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setHover(Math.min(last, Math.max(0, Math.round(((e.clientX - box.left) / box.width) * last))));
        }}
        onPointerLeave={() => setHover(null)}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <defs>
            <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="var(--color-accent)" stopOpacity={0.2} />
              <stop offset="1" stopColor="var(--color-accent)" stopOpacity={0} />
            </linearGradient>
          </defs>
          {[0, 50, 100].map((h) => (
            <path key={h} d={`M0 ${h}H100`} className="stroke-line" vectorEffect="non-scaling-stroke" />
          ))}
          <path d={`${line}L100 100L0 100Z`} fill={`url(#${fade})`} />
          <path
            d={line}
            fill="none"
            className="stroke-accent"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          {hover !== null && (
            <path d={`M${x(at)} 0V100`} className="stroke-line-strong" vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        <span
          className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-surface"
          style={{ left: `${x(at)}%`, top: `${y(points[at].value)}%` }}
        />
        {hover !== null && (
          <div
            className="absolute z-10 pointer-events-none"
            style={{ left: `${x(at)}%`, top: `${y(points[at].value)}%`, transform: `translate(-${x(at)}%, calc(-100% - 12px))` }}
          >
            <div
              dir={locale === "ar" ? "rtl" : "ltr"}
              className="bg-ink text-white rounded-sm shadow-pop px-3 py-2 whitespace-nowrap"
            >
              <div className="text-2xs opacity-75">{formatMonth(points[at].month, locale)}</div>
              <div className="text-xs font-semibold num">{money(points[at].value)}</div>
            </div>
          </div>
        )}
      </div>
      <div aria-hidden="true" className="col-start-2 relative h-6 mt-2 me-2">
        {points.map((p, i) => (
          <span
            key={p.month}
            className={cn(
              "absolute text-2xs whitespace-nowrap",
              i === last ? "end-0" : "-translate-x-1/2",
              i === at ? "text-ink font-semibold" : "text-faint",
              (last - i) % 3 !== 0 && "hidden md:block",
              i === 0 && "md:translate-x-0",
            )}
            style={i === last ? undefined : { left: `${x(i)}%` }}
          >
            {formatMonthTick(p.month, locale)}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Repairs                                                             */
/* ------------------------------------------------------------------ */

export function StagePanel({
  open,
  stages,
  currency,
}: {
  open: number;
  stages: { status: OpenStage; count: number; value: number }[];
  currency: CurrencyCode;
}) {
  const { t, locale } = useLocale();
  return (
    <Panel
      title={t("mgr.stages")}
      hint={t("mgr.stagesHint")}
      action={
        <Link href="/service" className={PANEL_LINK}>
          {t("dash.viewAll")}
        </Link>
      }
    >
      {open === 0 ? (
        <EmptyState compact title={t("mgr.stagesEmpty")} />
      ) : (
        <>
          <Num className="block text-lg font-semibold leading-tight pt-4 [html[dir=rtl]_&]:text-right">{open}</Num>
          <div aria-hidden="true" className="flex gap-0.5 h-3 mt-3 rounded-full overflow-hidden">
            {stages
              .filter((s) => s.count > 0)
              .map((s) => (
                <span key={s.status} className={stageFill(s.status)} style={{ flexGrow: s.count, flexBasis: 0 }} />
              ))}
          </div>
          <ul className="grid sm:grid-cols-2 xl:grid-cols-5 gap-x-6 mt-3">
            {stages.map((s) => (
              <li
                key={s.status}
                className={cn("flex xl:flex-col items-center xl:items-start gap-x-2.5 min-h-11 py-1.5", s.count === 0 && "text-faint")}
              >
                <span className="flex items-center gap-2 flex-1 xl:flex-none min-w-0 text-xs xl:text-2xs">
                  <span aria-hidden="true" className={cn("size-2 rounded-full shrink-0", stageFill(s.status))} />
                  {t(serviceKey(s.status))}
                </span>
                {s.value > 0 && (
                  <Num className="text-2xs text-muted xl:order-last">{formatMoneyWhole(s.value, currency, locale)}</Num>
                )}
                <Num className="text-base font-semibold min-w-5 text-end xl:min-w-0">{s.count}</Num>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

export interface StuckRow {
  id: string;
  name: string;
  customer: string;
  status: ServiceStatus;
  days: number;
  limit: number;
  technician: string | null;
}

export function StuckPanel({ rows, total }: { rows: StuckRow[]; total: number }) {
  const { t, locale } = useLocale();
  const days = (n: number) => countedPhrase(locale, "day", n);
  return (
    <Panel
      title={t("mgr.stuck")}
      hint={t("mgr.stuckHint")}
      action={
        total > rows.length && (
          <Link href="/service" className={PANEL_LINK}>
            {t("dash.viewAll")} <Num className="ms-1">{total}</Num>
          </Link>
        )
      }
    >
      {rows.length === 0 ? (
        <AllGood title={t("mgr.stuckNone")} hint={t("mgr.stuckNoneHint")} />
      ) : (
        <ul className="-mb-2">
          {rows.map((r) => (
            <li key={r.id} className="hairline-b last:border-b-0">
              <Link
                href={`/service/${r.id}`}
                className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-4 gap-y-1 py-3 hover:bg-sunken active:bg-sunken transition-colors"
              >
                <span className="min-w-0">
                  <span className="block text-xs font-medium truncate">
                    <bdi>{r.name}</bdi>
                  </span>
                  <span className="block text-2xs text-muted truncate">
                    <bdi>{r.customer}</bdi>
                  </span>
                </span>
                <span className="justify-self-end sm:justify-self-start">
                  <StatusPill status={r.status} />
                </span>
                <span className="max-sm:col-span-2 max-sm:flex max-sm:justify-between min-w-0 text-2xs">
                  <span className="block">
                    <span className="font-semibold text-danger">{t("mgr.stuckDays", { d: days(r.days) })}</span>
                  </span>
                  <span className="block text-muted">
                    <bdi>{r.technician ?? t("mgr.unassigned")}</bdi>
                    {locale === "ar" ? "، " : ", "}
                    {t("mgr.stuckLimit", { d: days(r.limit) })}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export interface TeamRow {
  id: string | null;
  name: string | null;
  open: number;
  stuck: number;
  finished: number;
}

export function TeamPanel({ rows }: { rows: TeamRow[] }) {
  const { t } = useLocale();
  const max = Math.max(...rows.map((r) => r.open), 1);
  return (
    <Panel title={t("mgr.team")} hint={t("mgr.teamHint")}>
      {rows.length === 0 ? (
        <EmptyState compact title={t("mgr.teamEmpty")} />
      ) : (
        <ul className="grid gap-4 pt-4">
          {rows.map((r) => {
            const name = r.name ?? t("mgr.unassigned");
            return (
              <li key={r.id ?? "none"} className="flex items-center gap-3">
                <Avatar name={name} person className="size-9 text-xs" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-xs font-medium truncate">
                      <bdi>{name}</bdi>
                    </span>
                    <Num className="text-base font-semibold">{r.open}</Num>
                  </div>
                  <div aria-hidden="true" className="flex h-1.5 mt-1 rounded-full bg-sunken overflow-hidden">
                    <span className="bg-accent" style={{ width: `${((r.open - r.stuck) / max) * 100}%` }} />
                    <span className="bg-danger" style={{ width: `${(r.stuck / max) * 100}%` }} />
                  </div>
                  <p className="flex flex-wrap gap-x-3 text-2xs text-muted mt-1">
                    {r.stuck > 0 && <span className="text-danger">{t("mgr.teamStuck", { n: r.stuck })}</span>}
                    {r.id && <span>{t("mgr.teamFinished", { n: r.finished })}</span>}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/* ------------------------------------------------------------------ */
/* Who recorded what                                                   */
/* ------------------------------------------------------------------ */

export interface ActivityRow {
  id: number;
  who: string;
  what: string;
  /** The record's number or name, when it has one worth showing. */
  target?: string;
  amount?: string;
  time: string;
  href: string;
}

export function ActivityPanel({ days }: { days: { day: string; rows: ActivityRow[] }[] }) {
  const { t } = useLocale();
  return (
    <Panel
      title={t("mgr.activity")}
      action={
        <Link href="/settings/activity" className={PANEL_LINK}>
          {t("dash.viewAll")}
        </Link>
      }
    >
      {days.length === 0 ? (
        <EmptyState compact title={t("audit.empty")} hint={t("audit.emptyHint")} />
      ) : (
        days.map((d) => (
          <div key={d.day} className="pt-4">
            <h3 className="text-2xs text-muted">{d.day}</h3>
            <ul className="mt-1">
              {d.rows.map((r) => (
                <li key={r.id}>
                  <Link href={r.href} className="flex items-start gap-3 py-2 rounded-sm hover:bg-sunken active:bg-sunken transition-colors">
                    <Avatar name={r.who} person className="size-7 mt-0.5" />
                    <span className="min-w-0 flex-1 text-xs">
                      <span className="flex items-baseline justify-between gap-3">
                        <bdi className="font-medium truncate">{r.who}</bdi>
                        <Num className="text-2xs text-faint shrink-0">{r.time}</Num>
                      </span>
                      <span className="block text-2xs text-muted">
                        {r.what} {r.target && <bdi className="text-ink inline-block">{r.target}</bdi>}{" "}
                        {r.amount && <Num className="text-ink">{r.amount}</Num>}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </Panel>
  );
}
