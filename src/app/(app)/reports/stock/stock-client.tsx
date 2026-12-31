"use client";

import { useState } from "react";
import type { CurrencyCode, Item } from "@/lib/data/types";
import type { StockRow } from "@/lib/reports";
import { useLocale } from "@/lib/i18n/context";
import { formatMoney, formatMoneyWhole, formatNumber } from "@/lib/money";
import { Figures } from "@/components/app/figures";
import { Num, Segmented } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/table";

type Row = StockRow & { name: string; sku: string; type: Item["itemType"] };
const SLEEPS_AFTER = 90;
const asleep = (r: Row) => r.idle === null || r.idle >= SLEEPS_AFTER;

export function StockClient({ rows, currency, full }: { rows: Row[]; currency: CurrencyCode; full: boolean }) {
  const { t, locale } = useLocale();
  const [show, setShow] = useState<"all" | "asleep">("all");
  const money = (n: number) => formatMoney(n, currency, locale);
  const whole = (n: number) => formatMoneyWhole(n, currency, locale);
  const value = (list: Row[]) => list.reduce((s, r) => s + r.value, 0);
  const slow = rows.filter(asleep);

  const columns: Column<Row>[] = [
    {
      key: "name",
      header: t("label.name"),
      sort: (r) => r.name,
      search: (r) => `${r.name} ${r.sku}`,
      render: (r) => <bdi>{r.name}</bdi>,
      excel: (r) => r.name,
    },
    {
      key: "sku",
      header: t("label.sku"),
      width: "150px",
      phone: "meta",
      sort: (r) => r.sku,
      render: (r) => <Num className="text-2xs text-muted">{r.sku}</Num>,
      excel: (r) => r.sku,
    },
    {
      key: "idle",
      header: t("report.noMovementDays"),
      width: "160px",
      align: "end",
      sort: (r) => r.idle ?? Infinity,
      render: (r) => (
        <Num className={asleep(r) ? "text-danger font-semibold" : "text-muted"}>
          {r.idle === null ? "—" : formatNumber(r.idle, locale, 0)}
        </Num>
      ),
      excel: (r) => r.idle ?? "",
    },
    {
      key: "qty",
      header: t("label.onHand"),
      width: "110px",
      align: "end",
      phone: full ? undefined : "value",
      sort: (r) => r.qty,
      render: (r) => <Num className="font-semibold">{formatNumber(r.qty, locale)}</Num>,
      excel: (r) => r.qty,
    },
    ...(full
      ? ([
          {
            key: "cost",
            header: t("label.cost"),
            width: "130px",
            align: "end",
            tertiary: true,
            sort: (r) => r.cost,
            render: (r) => <Num className="text-muted">{money(r.cost)}</Num>,
            excel: (r) => r.cost,
          },
          {
            key: "value",
            header: t("report.value"),
            width: "150px",
            align: "end",
            phone: "value",
            sort: (r) => r.value,
            render: (r) => <Num className="font-semibold">{money(r.value)}</Num>,
            excel: (r) => r.value,
          },
        ] satisfies Column<Row>[])
      : []),
  ];

  return (
    <>
      <Figures
        items={[
          ...(full ? [{ label: t("report.stockValuation"), value: whole(value(rows)) }] : []),
          { label: t("report.itemsInStock"), value: formatNumber(rows.length, locale, 0) },
          {
            label: t("report.asleep"),
            value: formatNumber(slow.length, locale, 0),
            tone: slow.length ? ("bad" as const) : undefined,
            note: full && slow.length ? <Num>{whole(value(slow))}</Num> : undefined,
          },
        ]}
      />
      <div className="mb-3 no-print">
        <Segmented
          ariaLabel={t("action.filter")}
          value={show}
          onChange={setShow}
          options={[
            { value: "all", label: t("report.allStock") },
            { value: "asleep", label: t("report.asleep") },
          ]}
        />
      </div>
      <DataTable
        rows={show === "all" ? rows : slow}
        columns={columns}
        rowKey={(r) => r.id}
        exportName={t("report.stock")}
        emptyTitle={t("report.noneAsleep")}
        pageSize={30}
      />
    </>
  );
}
