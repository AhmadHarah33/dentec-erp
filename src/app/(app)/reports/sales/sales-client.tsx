"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CurrencyCode } from "@/lib/data/types";
import type { SalesBy, SalesRow } from "@/lib/reports";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/i18n/context";
import { formatMonth } from "@/lib/dates";
import { formatMoney, formatMoneyWhole, formatNumber, round2 } from "@/lib/money";
import { countedPhrase } from "@/lib/plural";
import { cn } from "@/lib/cn";
import { Figures } from "@/components/app/figures";
import { LineChart } from "@/components/ui/charts";
import { DateInput } from "@/components/ui/date-input";
import { Num, Segmented } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/table";

type Row = SalesRow & { name: string };
const HEAD: Record<SalesBy, MessageKey> = { item: "label.item", customer: "label.customer", seller: "label.seller" };

export function SalesClient({
  from,
  to,
  presets,
  total,
  count,
  months,
  tables,
  currency,
  full,
}: {
  from: string;
  to: string;
  presets: { key: MessageKey; from: string; to: string }[];
  total: number;
  count: number;
  months: { month: string; value: number; count: number }[];
  tables: Record<SalesBy, Row[]>;
  currency: CurrencyCode;
  full: boolean;
}) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [by, setBy] = useState<SalesBy>("item");
  const money = (n: number) => formatMoney(n, currency, locale);
  const whole = (n: number) => formatMoneyWhole(n, currency, locale);
  const go = (a: string, b: string) => router.replace(`/reports/sales?from=${a}&to=${b}`, { scroll: false });
  const current = presets.find((p) => p.from === from && p.to === to)?.key ?? "";

  const rows = tables[by];
  const net = round2(rows.reduce((s, r) => s + r.net, 0));
  const profit = round2(net - rows.reduce((s, r) => s + r.cost, 0));
  const share = (r: Row) => (net > 0 ? (r.net / net) * 100 : 0);

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: t(HEAD[by]),
      sort: (r) => r.name,
      search: (r) => r.name,
      render: (r) => <bdi>{r.name}</bdi>,
      excel: (r) => r.name,
    },
    {
      key: "count",
      header: by === "item" ? t("report.unitsSold") : t("nav.invoices"),
      width: "110px",
      align: "end",
      phone: "meta",
      sort: (r) => (by === "item" ? r.units : r.invoices),
      render: (r) => <Num className="text-muted">{formatNumber(by === "item" ? r.units : r.invoices, locale)}</Num>,
      phoneRender: (r) => (
        <span className="text-2xs text-muted">
          {by === "item" ? t("report.unitsSold") : t("nav.invoices")}: <Num>{formatNumber(by === "item" ? r.units : r.invoices, locale)}</Num>
        </span>
      ),
      excel: (r) => (by === "item" ? r.units : r.invoices),
    },
    {
      key: "share",
      header: t("report.share"),
      width: "170px",
      sort: (r) => r.net,
      render: (r) => (
        <span className="flex items-center gap-2">
          <span aria-hidden="true" className="flex-1 h-1.5 rounded-full bg-sunken overflow-hidden">
            <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(share(r), 1)}%` }} />
          </span>
          <Num className="w-10 text-end text-2xs text-muted">{formatNumber(share(r), locale, 0)}%</Num>
        </span>
      ),
      excel: (r) => round2(share(r)),
    },
    {
      key: "net",
      header: t("report.pl.sales"),
      width: "150px",
      align: "end",
      phone: "value",
      sort: (r) => r.net,
      render: (r) => <Num className="font-semibold">{money(r.net)}</Num>,
      excel: (r) => r.net,
    },
    ...(full
      ? ([
          {
            key: "cost",
            header: t("report.pl.goods"),
            width: "140px",
            align: "end",
            tertiary: true,
            sort: (r) => r.cost,
            render: (r) => <Num className="text-muted">{money(r.cost)}</Num>,
            excel: (r) => r.cost,
          },
          {
            key: "profit",
            header: t("report.pl.gross"),
            width: "140px",
            align: "end",
            sort: (r) => r.net - r.cost,
            render: (r) => (
              <Num className={cn(r.net - r.cost < 0 ? "text-danger" : "text-success")}>{money(round2(r.net - r.cost))}</Num>
            ),
            excel: (r) => round2(r.net - r.cost),
          },
        ] satisfies Column<Row>[])
      : []),
  ];

  return (
    <>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mb-4 no-print">
        <Segmented
          ariaLabel={t("report.period")}
          value={current}
          onChange={(key) => {
            const p = presets.find((x) => x.key === key);
            if (p) go(p.from, p.to);
          }}
          options={presets.map((p) => ({ value: p.key as string, label: t(p.key) }))}
        />
        <div className="flex items-center gap-2 max-md:w-full md:ms-auto">
          <DateInput value={from} onChange={(v) => v && go(v, v > to ? v : to)} className="max-md:flex-1 md:w-36" />
          <span className="text-faint">–</span>
          <DateInput value={to} onChange={(v) => v && go(v < from ? v : from, v)} className="max-md:flex-1 md:w-36" />
        </div>
      </div>

      <Figures
        items={[
          { label: t("report.withTax"), value: whole(total) },
          { label: t("report.pl.sales"), value: whole(net) },
          ...(full
            ? [{ label: t("report.pl.gross"), value: whole(profit), tone: profit < 0 ? ("bad" as const) : ("good" as const) }]
            : []),
          { label: t("nav.invoices"), value: formatNumber(count, locale, 0) },
          { label: t("report.avgInvoice"), value: whole(count ? total / count : 0) },
        ]}
      />

      {months.length > 1 && (
        <div className="mb-6">
          <LineChart
            points={months.map((m) => ({
              label: formatMonth(m.month, locale),
              value: m.value,
              meta: t("dash.fromInvoices", { d: countedPhrase(locale, "invoice", m.count) }),
            }))}
            currency={currency}
            locale={locale}
          />
        </div>
      )}

      <div className="mb-3 no-print">
        <Segmented
          ariaLabel={t("report.splitBy")}
          value={by}
          onChange={setBy}
          options={[
            { value: "item", label: t("report.byItem") },
            { value: "customer", label: t("report.byCustomer") },
            { value: "seller", label: t("report.bySeller") },
          ]}
        />
      </div>
      <DataTable
        key={by}
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id || "none"}
        onRowClick={
          by === "customer"
            ? (r) => router.push(`/customers/${r.id}`)
            : undefined
        }
        exportName={`${t("report.sales")}-${t(HEAD[by])}`}
        emptyTitle={t("report.noSales")}
      />
    </>
  );
}
