"use client";

import { useMemo, useState } from "react";
import type { CurrencyCode, PurchaseOrder, Supplier, Warehouse } from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import { localName, PURCHASE_TONE, PURCHASE_STATUSES, purchaseKey } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { countedPhrase } from "@/lib/plural";
import type { Locale } from "@/lib/i18n";
import { IconPlus } from "@/components/ui/icons";
import { purchaseTotalBase } from "@/lib/queries";
import { formatDate } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page";
import { PageTabs } from "@/components/ui/tabs";
import { PURCHASING_TABS } from "@/lib/tabs";
import { Badge, Num, Select, LinkButton } from "@/components/ui/primitives";
import { DataTable, type Column, type RowGroup } from "@/components/ui/table";
import { Drawer, DrawerSection } from "@/components/ui/drawer";
import { DetailRow } from "@/components/ui/page";
import { DateInput } from "@/components/ui/date-input";
import { useCan } from "@/components/app/member-context";

export function PurchasesClient({
  orders,
  itemNames,
  suppliers,
  warehouses,
  currency,
  locale,
}: {
  orders: PurchaseOrder[];
  itemNames: Record<string, string>;
  suppliers: Supplier[];
  warehouses: Warehouse[];
  currency: CurrencyCode;
  locale: Locale;
}) {
  const t = useT();
  const canEdit = useCan("purchasing", "edit");
  const [viewing, setViewing] = useState<PurchaseOrder | null>(null);
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const money = (n: number) => formatMoney(n, currency, locale);
  const supplierById = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers]);
  const warehouseById = useMemo(() => new Map(warehouses.map((w) => [w.id, w])), [warehouses]);

  const rows = useMemo(
    () =>
      orders.filter((o) => {
        if (status && o.status !== status) return false;
        if (from && o.date < from) return false;
        if (to && o.date > to) return false;
        return true;
      }),
    [orders, status, from, to],
  );

  const waiting = useMemo(
    () => orders.filter((o) => o.status === "ordered" || o.status === "partial"),
    [orders],
  );

  // What is still on its way comes before what has arrived.
  const groups: RowGroup[] = (["partial", "ordered", "draft", "received", "cancelled"] as const).map(
    (s) => ({ key: s, label: t(purchaseKey(s)), tone: PURCHASE_TONE[s] }),
  );

  const columns: Column<PurchaseOrder>[] = [
    {
      key: "supplier",
      header: t("label.supplier"),
      sort: (r) => supplierById.get(r.supplierId)?.name ?? "",
      search: (r) => `${supplierById.get(r.supplierId)?.name ?? ""} ${r.number}`,
      render: (r) => supplierById.get(r.supplierId)?.name ?? "—",
    },
    {
      key: "number",
      header: t("label.number"),
      width: "140px",
      phone: "meta",
      sort: (r) => r.number,
      render: (r) => <Num className="text-muted text-2xs">{r.number}</Num>,
    },
    {
      key: "date",
      header: t("label.date"),
      width: "110px",
      phone: "meta",
      sort: (r) => r.date,
      render: (r) => <Num className="text-muted text-2xs">{formatDate(r.date, locale)}</Num>,
    },
    {
      key: "warehouse",
      header: t("label.warehouse"),
      width: "140px",
      tertiary: true,
      sort: (r) => warehouseById.get(r.warehouseId)?.nameAr ?? "",
      render: (r) => (
        <span className="text-muted text-2xs">
          {localName(warehouseById.get(r.warehouseId), locale)}
        </span>
      ),
    },
    {
      key: "status",
      header: t("label.status"),
      width: "110px",
      sort: (r) => r.status,
      render: (r) => <Badge tone={PURCHASE_TONE[r.status]}>{t(purchaseKey(r.status))}</Badge>,
    },
    {
      key: "lines",
      header: t("label.quantity"),
      width: "80px",
      align: "end",
      tertiary: true,
      sort: (r) => r.lines.length,
      render: (r) => <Num className="text-2xs text-muted">{r.lines.length}</Num>,
    },
    {
      key: "total",
      header: t("label.total"),
      width: "120px",
      align: "end",
      sort: (r) => purchaseTotalBase(r),
      render: (r) => <Num className="font-semibold">{money(purchaseTotalBase(r))}</Num>,
    },
  ];

  return (
    <>
      <PageHeader
        title={t("page.purchases.title")}
        subtitle={
          waiting.length > 0 ? (
            <>
              {t("lead.awaitingDelivery", { d: countedPhrase(locale, "order", waiting.length) })}
              {" "}
              <Num className="font-semibold text-ink">
                {money(waiting.reduce((s, o) => s + purchaseTotalBase(o), 0))}
              </Num>
            </>
          ) : (
            t("page.purchases.subtitle")
          )
        }
      />
      <PageTabs tabs={PURCHASING_TABS.map((x) => ({ href: x.href, label: t(x.labelKey) }))} />

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(r) => r.id}
        onRowClick={(r) => setViewing(r)}
        avatar={(r) => supplierById.get(r.supplierId)?.name ?? "—"}
        groups={groups}
        groupOf={(r) => r.status}
        folded={["cancelled"]}
        filtersActive={Boolean(status || from || to)}
        action={
          canEdit && (
            <LinkButton href="/purchases/new" variant="primary">
              <IconPlus size={18} />
              {t("page.purchases.new")}
            </LinkButton>
          )
        }
        emptyTitle={t("empty.purchases")}
        filters={
          <>
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-36"
              aria-label={t("label.status")}
            >
              <option value="">{t("label.all")}</option>
              {PURCHASE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(purchaseKey(s))}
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

      <Drawer
        open={viewing !== null}
        onClose={() => setViewing(null)}
        title={viewing?.number ?? ""}
        meta={viewing ? supplierById.get(viewing.supplierId)?.name : undefined}
        badge={
          viewing && (
            <Badge tone={PURCHASE_TONE[viewing.status]}>{t(purchaseKey(viewing.status))}</Badge>
          )
        }
        footer={
          viewing && (
            <LinkButton href={"/purchases/" + viewing.id} variant="primary" className="w-full">
              {t("action.openFull")}
            </LinkButton>
          )
        }
      >
        {viewing && (
          <>
            <DrawerSection>
              <DetailRow label={t("label.supplier")}>
                {supplierById.get(viewing.supplierId)?.name ?? "—"}
              </DetailRow>
              <DetailRow label={t("label.warehouse")}>
                {localName(warehouseById.get(viewing.warehouseId), locale)}
              </DetailRow>
              <DetailRow label={t("label.date")}>
                <Num>{formatDate(viewing.date, locale)}</Num>
              </DetailRow>
              <DetailRow label={t("label.expectedDate")}>
                <Num>{formatDate(viewing.expectedDate, locale)}</Num>
              </DetailRow>
              <DetailRow label={t("label.total")}>
                <Num className="font-semibold">{money(purchaseTotalBase(viewing))}</Num>
              </DetailRow>
            </DrawerSection>

            <DrawerSection title={t("label.lines")}>
              {viewing.lines.map((line) => (
                <DetailRow key={line.id} label={line.description || (line.itemId && itemNames[line.itemId]) || "—"}>
                  <Num>
                    {/* Prices are in the order's own currency, not the books'. */}
                    {line.qty} × {formatMoney(line.unitPrice, viewing.currency, locale)}
                  </Num>
                </DetailRow>
              ))}
            </DrawerSection>
          </>
        )}
      </Drawer>
    </>
  );
}
