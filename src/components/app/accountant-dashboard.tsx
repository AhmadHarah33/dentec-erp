"use client";

/**
 * The accountant's dashboard. Layouts ported from Dashboardblocks
 * (dashboardblocks.com): stat-group "Plain Row", schedule-03 and breakdown-01.
 *
 * MIT License, Copyright (c) 2025 dashboardblocks
 */

import Link from "next/link";
import type { ReactNode } from "react";
import type { CashMove } from "@/lib/accountant";
import type { CurrencyCode } from "@/lib/data/types";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/i18n/context";
import { formatDate } from "@/lib/dates";
import { formatMoneyWhole, formatNumber } from "@/lib/money";
import { countedPhrase } from "@/lib/plural";
import { cn } from "@/lib/cn";
import { EmptyState } from "@/components/ui/page";
import { LinkButton, Num } from "@/components/ui/primitives";
import { AllGood, Panel, PANEL_LINK, SplitList, type SplitRow } from "./manager-dashboard";

export function CashPanel({ cash, currency, action }: { cash: CashMove; currency: CurrencyCode; action: ReactNode }) {
  const { t, locale } = useLocale();
  const money = (n: number) => formatMoneyWhole(n, currency, locale);
  const figures = [
    { label: t("acc.in"), value: cash.in, tone: cash.in > 0 ? "text-success" : "" },
    { label: t("acc.out"), value: cash.out, tone: "" },
    { label: t("acc.net"), value: cash.net, tone: cash.net < 0 ? "text-danger" : "" },
  ];
  return (
    <Panel title={t("acc.cash")} hint={t("acc.cashHint")} action={action}>
      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 pt-4">
        {figures.map((f, i) => (
          <div key={f.label} className={cn("min-w-0", i > 0 && "sm:border-s sm:border-line sm:ps-6", i === 2 && "max-sm:col-span-2")}>
            <dt className="text-2xs text-muted">{f.label}</dt>
            <dd className={cn("text-xl lg:text-2xl font-medium leading-tight mt-1", f.tone)}>
              <Num>{money(f.value)}</Num>
            </dd>
          </div>
        ))}
      </dl>
      {cash.methods.length === 0 ? (
        <p className="text-xs text-muted mt-5">{t("acc.cashEmpty")}</p>
      ) : (
        <table className="w-full mt-5 text-xs">
          <thead>
            <tr className="text-2xs text-muted">
              <th className="font-normal text-start pb-2">{t("acc.method")}</th>
              <th className="font-normal text-end pb-2">{t("acc.in")}</th>
              <th className="font-normal text-end pb-2">{t("acc.out")}</th>
            </tr>
          </thead>
          <tbody>
            {cash.methods.map((m) => (
              <tr key={m.method} className="hairline-t">
                <th scope="row" className="font-normal text-start h-11">
                  {t(`method.${m.method}`)}
                </th>
                {[m.in, m.out].map((v, i) => (
                  <td key={i} className={cn("text-end", v === 0 && "text-faint")}>
                    <Num>{money(v)}</Num>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="text-2xs text-faint mt-4">{t("acc.cashNote")}</p>
    </Panel>
  );
}

export interface OwedRow {
  id: string;
  number: string;
  customer: string;
  amount: number;
  due: string;
  late: number;
}

export function OwedPanel({
  rows,
  count,
  total,
  overdue,
  currency,
}: {
  rows: OwedRow[];
  /** How many there are in all; `rows` may be the first few. */
  count: number;
  total: number;
  overdue: number;
  currency: CurrencyCode;
}) {
  const { t, locale } = useLocale();
  const money = (n: number) => formatMoneyWhole(n, currency, locale);
  const days = (n: number) => countedPhrase(locale, "day", n);
  return (
    <Panel
      title={t("acc.owed")}
      action={
        count > rows.length && (
          <Link href="/invoices" className={PANEL_LINK}>
            {t("dash.viewAll")} <Num className="ms-1">{count}</Num>
          </Link>
        )
      }
    >
      {rows.length === 0 ? (
        <AllGood title={t("acc.owedNone")} />
      ) : (
        <>
          <dl className="flex gap-10 pt-4 pb-4 hairline-b">
            <div>
              <dt className="text-2xs text-muted">{t("acc.owedAll")}</dt>
              <dd className="text-xl font-medium leading-tight">
                <Num>{money(total)}</Num>
              </dd>
            </div>
            <div>
              <dt className="text-2xs text-muted">{t("acc.owedLate")}</dt>
              <dd className={cn("text-xl font-medium leading-tight", overdue > 0 && "text-danger")}>
                <Num>{money(overdue)}</Num>
              </dd>
            </div>
          </dl>
          <ul className="-mb-2">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center gap-3 hairline-b last:border-b-0">
                <Link
                  href={`/invoices/${r.id}`}
                  className="flex-1 min-w-0 flex items-center gap-4 min-h-16 py-2.5 hover:bg-sunken active:bg-sunken transition-colors"
                >
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-medium lg:truncate">
                      <bdi>{r.customer}</bdi>
                    </span>
                    <Num className="text-2xs text-muted">{r.number}</Num>
                  </span>
                  <span className="shrink-0 flex flex-col items-end text-end">
                    <Num className="text-xs font-semibold">{money(r.amount)}</Num>
                    <span
                      className={cn("text-2xs", r.late > 0 ? "font-semibold text-danger" : r.late === 0 ? "text-warn" : "text-muted")}
                      title={formatDate(r.due, locale)}
                    >
                      {r.late > 0
                        ? t("acc.late", { d: days(r.late) })
                        : r.late === 0
                          ? t("acc.dueToday")
                          : t("acc.dueIn", { d: days(-r.late) })}
                    </span>
                  </span>
                </Link>
                <LinkButton
                  size="sm"
                  href={`/invoices/${r.id}?new=payment`}
                  aria-label={t("acc.pay", { name: r.customer })}
                  className="shrink-0 max-md:h-11"
                >
                  {t("home.collect")}
                </LinkButton>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

export interface ForgottenRow {
  id: string;
  name: string;
  customer: string;
  value: number;
  date: string;
}

export function ForgottenPanel({ rows, currency }: { rows: ForgottenRow[]; currency: CurrencyCode }) {
  const { t, locale } = useLocale();
  return (
    <Panel title={t("acc.forgotten")} hint={t("acc.forgottenHint")}>
      {rows.length === 0 ? (
        <AllGood title={t("acc.forgottenNone")} hint={t("acc.forgottenNoneHint")} />
      ) : (
        <ul className="-mb-2">
          {rows.map((r) => (
            <li key={r.id} className="hairline-b last:border-b-0">
              <Link
                href={`/service/${r.id}`}
                className="flex items-center gap-4 min-h-16 py-2.5 hover:bg-sunken active:bg-sunken transition-colors"
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-medium lg:truncate">
                    <bdi>{r.name}</bdi>
                  </span>
                  <span className="block text-2xs text-muted truncate">
                    <bdi>{r.customer}</bdi>
                  </span>
                </span>
                <span className="shrink-0 flex flex-col items-end">
                  {r.value > 0 ? (
                    <Num className="text-xs font-semibold">{formatMoneyWhole(r.value, currency, locale)}</Num>
                  ) : (
                    <span className="text-2xs font-semibold text-warn">{t("acc.noPrice")}</span>
                  )}
                  <Num className="text-2xs text-muted">{formatDate(r.date, locale)}</Num>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

const SHADES = ["bg-accent", "bg-accent/80", "bg-accent/65", "bg-accent/50", "bg-accent/40", "bg-accent/30", "bg-accent/20"];

export function ExpensePanel({
  rows,
  month,
  currency,
}: {
  rows: { category: string; value: number }[];
  month: string;
  currency: CurrencyCode;
}) {
  const { t, locale } = useLocale();
  const split: SplitRow[] = rows.map((r, i) => ({
    key: r.category,
    label: t(`expense.${r.category}` as MessageKey),
    value: r.value,
    href: "/accounting/expenses",
    fill: SHADES[i],
  }));
  return (
    <Panel title={t("acc.expenses")} hint={month}>
      {rows.length === 0 ? (
        <EmptyState compact title={t("acc.expensesNone")} />
      ) : (
        <>
          <p className="text-xl lg:text-2xl font-medium leading-tight pt-4 mb-4">
            <Num>{formatMoneyWhole(rows.reduce((s, r) => s + r.value, 0), currency, locale)}</Num>
          </p>
          <SplitList rows={split} currency={currency} />
        </>
      )}
    </Panel>
  );
}

export function RatesPanel({ base, currencies }: { base: CurrencyCode; currencies: { code: CurrencyCode; rate: number }[] }) {
  const { t, locale } = useLocale();
  const others = currencies.filter((c) => c.code !== base && c.rate > 0);
  if (others.length === 0) return null;
  return (
    <Panel title={t("acc.rates")} hint={t("acc.ratesHint")}>
      <ul>
        {others.map((c) => {
          // Said the way people say it: one of the dearer currency is so many of the cheaper.
          const [one, many, rate] = c.rate < 1 ? [base, c.code, 1 / c.rate] : [c.code, base, c.rate];
          return (
            <li key={c.code} className="flex items-center justify-between gap-4 min-h-12 hairline-b">
              <Num className="text-xs text-muted">1 {one}</Num>
              <Num className="text-base font-semibold">
                {formatNumber(rate, locale, 2)} {many}
              </Num>
            </li>
          );
        })}
      </ul>
      <Link href="/accounting/rates" className="inline-flex items-center min-h-11 lg:min-h-0 mt-2 lg:mt-3 text-xs text-accent hover:underline">
        {t("acc.ratesChange")}
      </Link>
    </Panel>
  );
}
