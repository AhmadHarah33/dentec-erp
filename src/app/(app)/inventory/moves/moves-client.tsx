"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { CurrencyCode, Item, StockMove, Warehouse } from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import { localName, MOVE_TONE, MOVE_TYPES, moveKey } from "@/lib/labels";
import { formatMoney, formatNumber } from "@/lib/money";
import { formatDate, formatDateShort } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page";
import { Badge, Num, Select } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/table";
import { PageTabs } from "@/components/ui/tabs";
import { STOCK_TABS } from "@/lib/tabs";
import { DateInput } from "@/components/ui/date-input";

/** Where a move came from, as a link back to the document that caused it. */
function refHref(move: StockMove): string | null {
  if (!move.refId) return null;
  switch (move.refType) {
    case "sales_invoice":
      return `/invoices/${move.refId}`;
    case "purchase_order":
      return `/purchases/${move.refId}`;
    case "service_job":
      return `/service/${move.refId}`;
    default:
      return null;
  }
}

export function MovesClient({
  moves,
  items,
  warehouses,
  showCost,
  currency,
  locale,
}: {
  moves: StockMove[];
  items: Item[];
  warehouses: Warehouse[];
  showCost: boolean;
  currency: CurrencyCode;
  locale: string;
}) {
  const t = useT();
  const [type, setType] = useState("");
  const [warehouse, setWarehouse] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const warehouseById = useMemo(() => new Map(warehouses.map((w) => [w.id, w])), [warehouses]);

  const rows = useMemo(
    () =>
      moves.filter((m) => {
        if (type && m.type !== type) return false;
        if (warehouse && m.warehouseId !== warehouse) return false;
        if (from && m.date < from) return false;
        if (to && m.date > to) return false;
        return true;
      }),
    [moves, type, warehouse, from, to],
  );

  const netUnits = useMemo(() => rows.reduce((s, m) => s + m.qtyDelta, 0), [rows]);

  const columns: Column<StockMove>[] = [
    {
      key: "item",
      header: t("label.name"),
      sort: (r) => itemById.get(r.itemId)?.nameAr ?? "",
      search: (r) => {
        const item = itemById.get(r.itemId);
        return `${r.date} ${item?.nameAr ?? ""} ${item?.nameTr ?? ""} ${item?.sku ?? ""} ${r.note}`;
      },
      render: (r) => localName(itemById.get(r.itemId), locale),
    },
    {
      key: "date",
      header: t("label.date"),
      width: "110px",
      phone: "meta",
      sort: (r) => r.date + r.createdAt,
      excel: (r) => r.date,
      phoneRender: (r) => <Num>{formatDateShort(r.date, locale)}</Num>,
      render: (r) => <Num className="text-muted text-2xs">{formatDate(r.date, locale)}</Num>,
    },
    {
      key: "warehouse",
      header: t("label.warehouse"),
      width: "150px",
      phone: "meta",
      sort: (r) => warehouseById.get(r.warehouseId)?.nameAr ?? "",
      render: (r) => (
        <span className="text-muted text-2xs">
          {localName(warehouseById.get(r.warehouseId), locale)}
        </span>
      ),
    },
    {
      key: "type",
      header: t("label.type"),
      width: "120px",
      phone: "tag",
      sort: (r) => r.type,
      excel: (r) => t(moveKey(r.type)),
      phoneRender: (r) => <span className="text-2xs text-muted">{t(moveKey(r.type))}</span>,
      render: (r) => <Badge tone={MOVE_TONE[r.type]}>{t(moveKey(r.type))}</Badge>,
    },
    {
      key: "qty",
      header: t("label.quantity"),
      align: "end",
      width: "90px",
      phone: "value",
      sort: (r) => r.qtyDelta,
      render: (r) => (
        <Num className={r.qtyDelta > 0 ? "text-success font-semibold" : "font-semibold"}>
          {r.qtyDelta > 0 ? "+" : ""}
          {formatNumber(r.qtyDelta, locale)}
        </Num>
      ),
    },
    {
      key: "cost",
      header: t("label.cost"),
      align: "end",
      width: "110px",
      tertiary: true,
      sort: (r) => r.unitCost,
      render: (r) => (
        <Num className="text-muted text-2xs">{formatMoney(r.unitCost, currency, locale)}</Num>
      ),
    },
    {
      key: "ref",
      header: t("label.reference"),
      width: "150px",
      tertiary: true,
      search: (r) => r.note,
      render: (r) => {
        const href = refHref(r);
        const label = r.note || "—";
        return href ? (
          <Link href={href} className="text-2xs text-accent hover:underline num">
            {label}
          </Link>
        ) : (
          <span className="text-2xs text-faint">{label}</span>
        );
      },
    },
  ];

  return (
    <>
      <PageHeader
        title={t("page.moves.title")}
        subtitle={
          <>
            {t("lead.netUnits")}{" "}
            <Num className="font-semibold text-ink">
              {netUnits > 0 ? "+" : ""}
              {formatNumber(netUnits, locale)}
            </Num>
          </>
        }
      />
      <PageTabs tabs={STOCK_TABS.map((x) => ({ href: x.href, label: t(x.labelKey) }))} />

      <DataTable
        exportName={t("tab.moves")}
        rows={rows}
        columns={showCost ? columns : columns.filter((c) => c.key !== "cost")}
        rowKey={(r) => r.id}
        filtersActive={Boolean(type || warehouse || from || to)}
        pageSize={40}
        emptyTitle={t("empty.moves")}
        filters={
          <>
            <Select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="w-36"
              aria-label={t("label.type")}
            >
              <option value="">{t("label.all")}</option>
              {MOVE_TYPES.map((m) => (
                <option key={m} value={m}>
                  {t(moveKey(m))}
                </option>
              ))}
            </Select>
            <Select
              value={warehouse}
              onChange={(e) => setWarehouse(e.target.value)}
              className="w-40"
              aria-label={t("label.warehouse")}
            >
              <option value="">{t("label.all")}</option>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {localName(w, locale)}
                </option>
              ))}
            </Select>
            <DateInput
              value={from}
              onChange={(v) => setFrom(v)}
              className="w-40"
              placeholder={t("label.fromDate")}
              clearable
            />
            <DateInput
              value={to}
              onChange={(v) => setTo(v)}
              className="w-40"
              placeholder={t("label.toDate")}
              clearable
            />
          </>
        }
      />
    </>
  );
}
