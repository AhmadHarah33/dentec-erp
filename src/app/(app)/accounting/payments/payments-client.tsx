"use client";

import { useMemo, useState } from "react";
import type { Payment } from "@/lib/data/types";
import type { MoneyForms } from "@/lib/money-forms";
import { useLocale } from "@/lib/i18n/context";
import { formatDate } from "@/lib/dates";
import { PAYMENT_METHODS } from "@/lib/labels";
import { formatMoney, formatMoneyWhole, round2 } from "@/lib/money";
import { paymentBase } from "@/lib/queries";
import { useOpenFromUrl } from "@/lib/use-open-from-url";
import { useCan } from "@/components/app/member-context";
import { Figures } from "@/components/app/figures";
import { useMoneyWindows } from "@/components/app/money-windows";
import { IconPlus } from "@/components/ui/icons";
import { inMonth, lastMonth, MonthSelect } from "@/components/ui/month-select";
import { Badge, Button, Num, Select } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/table";
import { AccountingHeader } from "../header";

interface Row {
  payment: Payment;
  party: string;
  invoice: string;
}

export function PaymentsClient({ rows, forms }: { rows: Row[]; forms: MoneyForms }) {
  const { t, locale } = useLocale();
  const canEdit = useCan("finance", "edit");
  const { openPayment, windows } = useMoneyWindows(forms);
  const dates = useMemo(() => rows.map((r) => r.payment.date), [rows]);
  const [month, setMonth] = useState(() => lastMonth(dates));
  const [direction, setDirection] = useState("");
  const [method, setMethod] = useState("");
  useOpenFromUrl("payment", () => canEdit && openPayment(null));

  const shown = useMemo(
    () =>
      rows.filter(
        ({ payment: p }) =>
          inMonth(p.date, month) && (!direction || p.direction === direction) && (!method || p.method === method),
      ),
    [rows, month, direction, method],
  );
  const sum = (dir: "in" | "out") =>
    round2(shown.filter((r) => r.payment.direction === dir).reduce((s, r) => s + paymentBase(r.payment), 0));
  const whole = (n: number) => formatMoneyWhole(n, forms.base, locale);
  const got = sum("in");
  const paid = sum("out");

  const columns: Column<Row>[] = [
    {
      key: "party",
      header: t("payment.who"),
      sort: (r) => r.party,
      search: (r) => `${r.party} ${r.invoice} ${r.payment.reference} ${r.payment.note}`,
      render: (r) => <bdi>{r.party}</bdi>,
      excel: (r) => r.party,
    },
    {
      key: "direction",
      header: t("label.type"),
      width: "100px",
      phone: "meta",
      sort: (r) => r.payment.direction,
      render: (r) => (
        <Badge tone={r.payment.direction === "in" ? "success" : "danger"}>{t(`payment.${r.payment.direction}`)}</Badge>
      ),
      excel: (r) => t(`payment.${r.payment.direction}`),
    },
    {
      key: "date",
      header: t("label.date"),
      width: "120px",
      phone: "meta",
      sort: (r) => r.payment.date,
      render: (r) => <Num className="text-2xs text-muted">{formatDate(r.payment.date, locale)}</Num>,
      excel: (r) => r.payment.date,
    },
    {
      key: "invoice",
      header: t("payment.invoice"),
      width: "150px",
      sort: (r) => r.invoice,
      render: (r) => (r.invoice ? <Num className="text-2xs">{r.invoice}</Num> : <span className="text-faint">—</span>),
      excel: (r) => r.invoice,
    },
    {
      key: "method",
      header: t("label.method"),
      width: "110px",
      tertiary: true,
      sort: (r) => r.payment.method,
      render: (r) => <span className="text-2xs text-muted">{t(`method.${r.payment.method}`)}</span>,
      excel: (r) => t(`method.${r.payment.method}`),
    },
    {
      key: "reference",
      header: t("payment.reference"),
      width: "150px",
      tertiary: true,
      render: (r) => <Num className="text-2xs text-muted">{r.payment.reference || "—"}</Num>,
      excel: (r) => r.payment.reference,
    },
    {
      key: "currency",
      header: t("label.currency"),
      excelOnly: true,
      render: () => null,
      excel: (r) => r.payment.currency,
    },
    {
      key: "amount",
      header: t("label.amount"),
      width: "150px",
      align: "end",
      phone: "value",
      sort: (r) => paymentBase(r.payment),
      render: (r) => <Num className="font-semibold">{formatMoney(r.payment.amount, r.payment.currency, locale)}</Num>,
      excel: (r) => r.payment.amount,
    },
    {
      key: "base",
      header: t("money.worth", { c: t(`cur.${forms.base}`) }),
      width: "150px",
      align: "end",
      sort: (r) => paymentBase(r.payment),
      render: (r) => <Num className="text-muted">{formatMoney(paymentBase(r.payment), forms.base, locale)}</Num>,
      excel: (r) => paymentBase(r.payment),
    },
  ];

  const add = canEdit && (
    <Button variant="primary" onClick={() => openPayment(null)}>
      <IconPlus size={18} />
      {t("payment.new")}
    </Button>
  );

  return (
    <>
      <AccountingHeader title="page.accounting.payments" subtitle="payment.subtitle" />
      <Figures
        items={[
          { label: t("payment.gotIn"), value: whole(got), tone: got > 0 ? "good" : undefined },
          { label: t("payment.wentOut"), value: whole(paid) },
          { label: t("acc.net"), value: whole(got - paid), tone: got - paid < 0 ? "bad" : undefined },
        ]}
      />
      <DataTable
        rows={shown}
        columns={columns}
        rowKey={(r) => r.payment.id}
        onRowClick={canEdit ? (r) => openPayment(r.payment) : undefined}
        avatar={(r) => r.party}
        pageSize={30}
        action={add}
        exportName={t("page.accounting.payments")}
        extra={<MonthSelect dates={dates} value={month} onChange={setMonth} />}
        filtersActive={Boolean(direction || method)}
        filters={
          <>
            <Select value={direction} onChange={(e) => setDirection(e.target.value)} aria-label={t("label.type")} className="w-40">
              <option value="">{t("payment.both")}</option>
              <option value="in">{t("payment.in")}</option>
              <option value="out">{t("payment.out")}</option>
            </Select>
            <Select value={method} onChange={(e) => setMethod(e.target.value)} aria-label={t("label.method")} className="w-40">
              <option value="">{t("payment.anyMethod")}</option>
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {t(`method.${m}`)}
                </option>
              ))}
            </Select>
          </>
        }
        emptyTitle={t("empty.payments")}
        emptyAction={add}
      />
      {windows}
    </>
  );
}
