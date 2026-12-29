"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { MoneyForms } from "@/lib/money-forms";
import { AGING_BUCKETS, type AgingBucket, type AgingRow } from "@/lib/queries";
import { useLocale } from "@/lib/i18n/context";
import { formatMoney, formatMoneyWhole, round2 } from "@/lib/money";
import { cn } from "@/lib/cn";
import { useCan } from "@/components/app/member-context";
import { Figures } from "@/components/app/figures";
import { useMoneyWindows } from "@/components/app/money-windows";
import { StackBar } from "@/components/ui/charts";
import { Button, Num, Segmented } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/table";
import { AccountingHeader } from "../header";

type CustomerRow = AgingRow & { phone: string };
interface SupplierRow {
  id: string;
  name: string;
  orders: number;
  bought: number;
  paid: number;
  owed: number;
}

/** From not yet due to very late: one colour getting heavier, not five. */
const BUCKET_FILL: Record<AgingBucket, string> = {
  current: "var(--color-line-strong)",
  d30: "color-mix(in srgb, var(--color-danger) 25%, white)",
  d60: "color-mix(in srgb, var(--color-danger) 45%, white)",
  d90: "color-mix(in srgb, var(--color-danger) 70%, white)",
  d90plus: "var(--color-danger)",
};

export function DebtsClient({
  customers,
  suppliers,
  start,
  forms,
}: {
  customers: CustomerRow[];
  suppliers: SupplierRow[];
  start: "customers" | "suppliers";
  forms: MoneyForms;
}) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const canPay = useCan("finance", "edit");
  const { openPayment, windows } = useMoneyWindows(forms);
  const [side, setSide] = useState(start);
  const money = (n: number) => formatMoney(n, forms.base, locale);
  const whole = (n: number) => formatMoneyWhole(n, forms.base, locale);

  const owedToUs = round2(customers.reduce((s, r) => s + r.total, 0));
  const late = round2(customers.reduce((s, r) => s + r.total - r.buckets.current, 0));
  const weOwe = round2(suppliers.reduce((s, r) => s + Math.max(r.owed, 0), 0));

  // A button in a row that itself opens something.
  const pay = (label: string, onClick: () => void) => (
    <Button
      size="sm"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
    >
      {label}
    </Button>
  );

  const customerColumns: Column<CustomerRow>[] = [
    {
      key: "name",
      header: t("label.customer"),
      sort: (r) => r.name,
      search: (r) => `${r.name} ${r.phone}`,
      render: (r) => <bdi>{r.name}</bdi>,
      excel: (r) => r.name,
    },
    {
      key: "phone",
      header: t("label.phone"),
      excelOnly: true,
      render: () => null,
      excel: (r) => r.phone,
    },
    ...AGING_BUCKETS.map(
      (b): Column<CustomerRow> => ({
        key: b,
        header: t(`aging.${b}`),
        width: "120px",
        align: "end",
        tertiary: b === "d60" || b === "d90",
        sort: (r) => r.buckets[b],
        render: (r) => (
          <Num className={cn(r.buckets[b] === 0 ? "text-faint" : b === "d90plus" && "text-danger font-semibold")}>
            {r.buckets[b] === 0 ? "—" : whole(r.buckets[b])}
          </Num>
        ),
        excel: (r) => r.buckets[b],
      }),
    ),
    {
      key: "total",
      header: t("debts.all"),
      width: "130px",
      align: "end",
      phone: "value",
      sort: (r) => r.total,
      render: (r) => <Num className="font-semibold">{money(r.total)}</Num>,
      excel: (r) => r.total,
    },
    ...(canPay
      ? [
          {
            key: "pay",
            header: "",
            width: "110px",
            align: "end" as const,
            render: (r: CustomerRow) =>
              pay(t("debts.collect"), () => openPayment(null, { direction: "in", partyType: "customer", partyId: r.partyId })),
          },
        ]
      : []),
  ];

  const supplierColumns: Column<SupplierRow>[] = [
    {
      key: "name",
      header: t("label.supplier"),
      sort: (r) => r.name,
      search: (r) => r.name,
      render: (r) => <bdi>{r.name}</bdi>,
      excel: (r) => r.name,
    },
    {
      key: "orders",
      header: t("debts.orders"),
      width: "120px",
      align: "end",
      sort: (r) => r.orders,
      render: (r) => <Num className="text-muted">{r.orders}</Num>,
      excel: (r) => r.orders,
    },
    {
      key: "bought",
      header: t("debts.bought"),
      width: "150px",
      align: "end",
      sort: (r) => r.bought,
      render: (r) => <Num>{money(r.bought)}</Num>,
      excel: (r) => r.bought,
    },
    {
      key: "paid",
      header: t("debts.paid"),
      width: "150px",
      align: "end",
      sort: (r) => r.paid,
      render: (r) => <Num className="text-muted">{money(r.paid)}</Num>,
      excel: (r) => r.paid,
    },
    {
      key: "owed",
      header: t("debts.left"),
      width: "150px",
      align: "end",
      phone: "value",
      sort: (r) => r.owed,
      render: (r) => <Num className={cn("font-semibold", r.owed < 0 && "text-success")}>{money(r.owed)}</Num>,
      excel: (r) => r.owed,
    },
    ...(canPay
      ? [
          {
            key: "pay",
            header: "",
            width: "110px",
            align: "end" as const,
            render: (r: SupplierRow) =>
              pay(t("debts.payThem"), () => openPayment(null, { direction: "out", partyType: "supplier", partyId: r.id })),
          },
        ]
      : []),
  ];

  return (
    <>
      <AccountingHeader title="debts.title" subtitle="debts.subtitle" />
      <Figures
        items={[
          { label: t("debts.toUs"), value: whole(owedToUs) },
          { label: t("debts.late"), value: whole(late), tone: late > 0 ? "bad" : undefined },
          { label: t("debts.weOwe"), value: whole(weOwe) },
        ]}
      />
      <div className="mb-4">
        <Segmented
          ariaLabel={t("debts.title")}
          value={side}
          onChange={setSide}
          options={[
            { value: "customers", label: t("debts.customers") },
            { value: "suppliers", label: t("debts.suppliers") },
          ]}
        />
      </div>

      {side === "customers" ? (
        <>
          {customers.length > 0 && (
            <div className="mb-6">
              <StackBar
                segments={AGING_BUCKETS.map((b) => ({
                  label: t(`aging.${b}`),
                  value: customers.reduce((s, r) => s + r.buckets[b], 0),
                  color: BUCKET_FILL[b],
                }))}
              />
              <ul className="flex flex-wrap gap-x-6 gap-y-2 mt-3 text-2xs">
                {AGING_BUCKETS.map((b) => (
                  <li key={b} className="flex items-center gap-2">
                    <span aria-hidden="true" className="size-2.5 rounded-xs" style={{ background: BUCKET_FILL[b] }} />
                    <span className="text-muted">{t(`aging.${b}`)}</span>
                    <Num className="font-semibold">{whole(customers.reduce((s, r) => s + r.buckets[b], 0))}</Num>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <DataTable
            key="customers"
            rows={customers}
            columns={customerColumns}
            rowKey={(r) => r.partyId}
            avatar={(r) => r.name}
            onRowClick={(r) => router.push(`/customers/${r.partyId}`)}
            exportName={t("debts.customers")}
            emptyTitle={t("debts.noneToUs")}
          />
        </>
      ) : (
        <DataTable
          key="suppliers"
          rows={suppliers}
          columns={supplierColumns}
          rowKey={(r) => r.id}
          avatar={(r) => r.name}
          onRowClick={(r) => router.push(`/suppliers/${r.id}`)}
          exportName={t("debts.suppliers")}
          emptyTitle={t("debts.noneWeOwe")}
        />
      )}
      {windows}
    </>
  );
}
