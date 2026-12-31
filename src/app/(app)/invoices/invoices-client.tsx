"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import type { CurrencyCode, SalesInvoice } from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import { INVOICE_STATUSES, INVOICE_TONE, invoiceKey } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { countedPhrase } from "@/lib/plural";
import type { Locale } from "@/lib/i18n";
import { formatDate, formatDateShort, daysOverdue } from "@/lib/dates";
import { PageHeader } from "@/components/ui/page";
import { LeadAction } from "@/components/ui/list-toolbar";
import { Badge, Button, LinkButton, Num, Select } from "@/components/ui/primitives";
import { DataTable, type Column, type RowGroup } from "@/components/ui/table";
import { Drawer, DrawerSection } from "@/components/ui/drawer";
import { DetailRow } from "@/components/ui/page";
import { IconMaximize, IconPlus } from "@/components/ui/icons";
import { DateInput } from "@/components/ui/date-input";
import { PageTabs } from "@/components/ui/tabs";
import { SALES_TABS } from "@/lib/tabs";
import { useCan } from "@/components/app/member-context";
import { useMoneyWindows } from "@/components/app/money-windows";
import type { MoneyForms } from "@/lib/money-forms";

export interface InvoiceRow {
  invoice: SalesInvoice;
  customerName: string;
  /** Who sold it; empty on old records. */
  sellerName: string;
  total: number;
  outstanding: number;
  /** The same figures in the invoice's own currency. */
  own: { total: number; paid: number; outstanding: number };
  /** What each line sells, in line order. */
  lineNames: string[];
}

function isLate(r: InvoiceRow): boolean {
  return (
    r.outstanding > 0.005 &&
    r.invoice.status !== "draft" &&
    r.invoice.status !== "void" &&
    daysOverdue(r.invoice.dueDate) > 0
  );
}

/** Late first: the list opens on what needs a phone call today. */
function groupOf(r: InvoiceRow): string {
  if (isLate(r)) return "overdue";
  return r.invoice.status === "partial" ? "issued" : r.invoice.status;
}

export function InvoicesClient({
  rows,
  forms,
  startStatus,
  currency,
  locale,
}: {
  rows: InvoiceRow[];
  forms: MoneyForms;
  /** The filter the list opens on, when a link asks for one. */
  startStatus: string;
  currency: CurrencyCode;
  locale: Locale;
}) {
  const t = useT();
  const canCreate = useCan("invoices", "draft");
  const canPay = useCan("finance", "edit");
  // By id, so the panel shows the new balance once a payment is saved.
  const [openId, setOpenId] = useState<string | null>(null);
  const open = rows.find((r) => r.invoice.id === openId) ?? null;
  const close = useCallback(() => setOpenId(null), []);
  const { openPayment, windows } = useMoneyWindows(forms);
  const [status, setStatus] = useState(startStatus);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const money = (n: number) => formatMoney(n, currency, locale);

  const takePayment = ({ invoice, own }: InvoiceRow) =>
    openPayment(
      null,
      {
        direction: "in",
        partyType: "customer",
        partyId: invoice.customerId,
        invoiceId: invoice.id,
        currency: invoice.currency,
        fxRate: invoice.fxRate,
        amount: own.outstanding,
      },
      true,
    );

  const filtered = useMemo(
    () =>
      rows.filter((r) => {
        if (status === "overdue" ? !isLate(r) : status && r.invoice.status !== status) return false;
        if (from && r.invoice.date < from) return false;
        if (to && r.invoice.date > to) return false;
        return true;
      }),
    [rows, status, from, to],
  );

  // The opening sentence describes the business, not the current filter.
  const outstanding = useMemo(() => rows.reduce((s, r) => s + r.outstanding, 0), [rows]);
  const late = useMemo(() => rows.filter(isLate), [rows]);

  const groups: RowGroup[] = [
    { key: "overdue", label: t("status.overdue"), tone: "danger" },
    { key: "issued", label: t("list.awaitingPayment"), tone: "progress" },
    { key: "draft", label: t("status.draft"), tone: "neutral" },
    { key: "paid", label: t("status.paid"), tone: "success" },
    { key: "void", label: t("status.void"), tone: "muted" },
  ];

  const columns: Column<InvoiceRow>[] = [
    {
      key: "customer",
      header: t("label.customer"),
      sort: (r) => r.customerName,
      search: (r) => `${r.customerName} ${r.invoice.number}`,
      phoneRender: (r) => r.customerName,
      // The headings already say the status; a part payment is the one they don't.
      render: (r) =>
        r.invoice.status === "partial" ? (
          <>
            <bdi>{r.customerName}</bdi>{" "}
            <Badge tone={INVOICE_TONE.partial}>{t(invoiceKey("partial"))}</Badge>
          </>
        ) : (
          r.customerName
        ),
    },
    {
      key: "number",
      header: t("label.number"),
      width: "140px",
      phone: "meta",
      sort: (r) => r.invoice.number,
      render: (r) => <Num className="text-muted text-2xs">{r.invoice.number}</Num>,
    },
    {
      key: "date",
      header: t("label.date"),
      width: "110px",
      phone: "meta",
      sort: (r) => r.invoice.date,
      render: (r) => (
        <Num className="text-muted text-2xs">{formatDate(r.invoice.date, locale)}</Num>
      ),
      phoneRender: (r) => <Num>{formatDateShort(r.invoice.date, locale)}</Num>,
    },
    {
      key: "due",
      header: t("label.dueDate"),
      width: "120px",
      tertiary: true,
      sort: (r) => r.invoice.dueDate,
      render: (r) => {
        const late = isLate(r);
        return (
          <Num className={late ? "text-danger text-2xs" : "text-muted text-2xs"}>
            {formatDate(r.invoice.dueDate, locale)}
          </Num>
        );
      },
    },
    {
      key: "seller",
      header: t("label.seller"),
      width: "130px",
      tertiary: true,
      sort: (r) => r.sellerName,
      search: (r) => r.sellerName,
      render: (r) => <span className="text-2xs text-muted"><bdi>{r.sellerName || "—"}</bdi></span>,
    },
    {
      key: "total",
      header: t("label.total"),
      align: "end",
      width: "130px",
      phone: "value",
      // One figure fits on a phone: what is still owed, or the total once paid.
      phoneRender: (r) => (
        <>
          <Num className={isLate(r) ? "font-semibold text-danger" : "font-semibold"}>
            {money(r.outstanding > 0.005 ? r.outstanding : r.total)}
          </Num>
          {r.invoice.status === "partial" && (
            <Badge tone={INVOICE_TONE.partial}>{t(invoiceKey("partial"))}</Badge>
          )}
        </>
      ),
      sort: (r) => r.total,
      render: (r) => <Num className="font-semibold">{money(r.total)}</Num>,
    },
    {
      key: "outstanding",
      header: t("label.balance"),
      align: "end",
      width: "130px",
      sort: (r) => r.outstanding,
      render: (r) => (
        <Num className={isLate(r) ? "text-danger" : r.outstanding > 0.005 ? "" : "text-faint"}>
          {r.outstanding > 0.005 ? money(r.outstanding) : "—"}
        </Num>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        title={t("page.invoices.title")}
        subtitle={
          <>
            {t("lead.owedToUs")} <Num className="font-semibold text-ink">{money(outstanding)}</Num>
            {". "}
            {late.length > 0 && (
              <LeadAction
                pressed={status === "overdue"}
                onClick={() => setStatus(status === "overdue" ? "" : "overdue")}
              >
                {t("lead.overdue", { d: countedPhrase(locale, "invoice", late.length) })}
              </LeadAction>
            )}
          </>
        }
      />
      <PageTabs tabs={SALES_TABS.map((x) => ({ href: x.href, label: t(x.labelKey) }))} />

      <DataTable
        exportName={t("nav.invoices")}
        rows={filtered}
        columns={columns}
        rowKey={(r) => r.invoice.id}
        onRowClick={(r) => setOpenId(r.invoice.id)}
        selectedKey={open?.invoice.id}
        groups={groups}
        groupOf={groupOf}
        folded={["void"]}
        filtersActive={Boolean(status || from || to)}
        action={
          canCreate && (
            <LinkButton href="/invoices/new" variant="primary">
              <IconPlus size={16} />
              {t("page.invoices.new")}
            </LinkButton>
          )
        }
        emptyTitle={t("empty.invoices")}
        emptyAction={
          canCreate && (
            <LinkButton href="/invoices/new" variant="primary">
              {t("page.invoices.new")}
            </LinkButton>
          )
        }
        filters={
          <>
            <Select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="w-36"
              aria-label={t("label.status")}
            >
              <option value="">{t("label.all")}</option>
              <option value="overdue">{t("status.overdue")}</option>
              {INVOICE_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(invoiceKey(s))}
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
        open={open !== null}
        onClose={close}
        title={open?.invoice.number ?? ""}
        meta={open?.customerName}
        badge={
          open && (
            <Badge tone={INVOICE_TONE[open.invoice.status]}>
              {t(invoiceKey(open.invoice.status))}
            </Badge>
          )
        }
        tools={
          open && (
            <Link
              href={"/invoices/" + open.invoice.id}
              aria-label={t("action.openFull")}
              title={t("action.openFull")}
              className="shrink-0 grid place-items-center size-11 -me-2 rounded-sm text-muted hover:text-ink hover:bg-sunken transition-colors"
            >
              <IconMaximize size={20} />
            </Link>
          )
        }
        footer={
          open &&
          canPay &&
          open.outstanding > 0.005 && (
            <Button variant="primary" className="w-full" onClick={() => takePayment(open)}>
              {t("action.recordPayment")}
            </Button>
          )
        }
      >
        {open && (
          <>
            <DrawerSection>
              <DetailRow label={t("label.customer")}>{open.customerName}</DetailRow>
              <DetailRow label={t("label.date")}>
                <Num>{formatDate(open.invoice.date, locale)}</Num>
              </DetailRow>
              <DetailRow label={t("label.dueDate")}>
                <Num
                  className={
                    open.outstanding > 0.005 && daysOverdue(open.invoice.dueDate) > 0
                      ? "text-danger"
                      : undefined
                  }
                >
                  {formatDate(open.invoice.dueDate, locale)}
                </Num>
              </DetailRow>
              <DetailRow label={t("label.currency")}>
                <Num>{open.invoice.currency}</Num>
              </DetailRow>
            </DrawerSection>

            <DrawerSection title={t("label.total")}>
              <DetailRow label={t("label.total")}>
                <OwnMoney
                  own={open.own.total}
                  base={open.total}
                  code={open.invoice.currency}
                  baseCode={currency}
                  locale={locale}
                  className="font-semibold"
                />
              </DetailRow>
              {/* A draft or a voided invoice has no outstanding balance by
                  definition, so reporting it as fully paid would be a lie. */}
              {open.invoice.status !== "draft" && open.invoice.status !== "void" && (
                <>
                  <DetailRow label={t("label.paid")}>
                    <OwnMoney
                      own={open.own.paid}
                      base={open.total - open.outstanding}
                      code={open.invoice.currency}
                      baseCode={currency}
                      locale={locale}
                    />
                  </DetailRow>
                  <DetailRow label={t("label.balance")}>
                    <OwnMoney
                      own={open.own.outstanding}
                      base={open.outstanding}
                      code={open.invoice.currency}
                      baseCode={currency}
                      locale={locale}
                      className={open.outstanding > 0.005 ? "text-danger font-semibold" : undefined}
                    />
                  </DetailRow>
                </>
              )}
            </DrawerSection>

            <DrawerSection title={t("label.lines")}>
              {open.invoice.lines.map((line, i) => (
                <DetailRow key={line.id} label={open.lineNames[i] || "—"}>
                  <Num>
                    {/* Prices are in the invoice's own currency, not the books'. */}
                    {line.qty} × {formatMoney(line.unitPrice, open.invoice.currency, locale)}
                  </Num>
                </DetailRow>
              ))}
            </DrawerSection>

            {open.invoice.notes && (
              <DrawerSection title={t("label.notes")}>
                <p className="text-2xs text-muted leading-relaxed py-2">{open.invoice.notes}</p>
              </DrawerSection>
            )}
          </>
        )}
      </Drawer>
      {windows}
    </>
  );
}

/** A figure in the invoice's currency, with its worth in the books under it. */
function OwnMoney({
  own,
  base,
  code,
  baseCode,
  locale,
  className,
}: {
  own: number;
  base: number;
  code: CurrencyCode;
  baseCode: CurrencyCode;
  locale: Locale;
  className?: string;
}) {
  return (
    <>
      <Num className={className}>{formatMoney(own, code, locale)}</Num>
      {code !== baseCode && (
        <span className="block text-2xs text-muted">
          <Num>{formatMoney(base, baseCode, locale)}</Num>
        </span>
      )}
    </>
  );
}
