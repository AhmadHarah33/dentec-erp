"use client";

import { useMemo, useState } from "react";
import type { CurrencyCode, Quote } from "@/lib/data/types";
import type { Locale } from "@/lib/i18n";
import { useT } from "@/lib/i18n/context";
import { formatDate } from "@/lib/dates";
import { QUOTE_TONE, quoteKey } from "@/lib/labels";
import { formatMoney } from "@/lib/money";
import { QUOTE_STATES, type QuoteState } from "@/lib/quotes";
import { SALES_TABS } from "@/lib/tabs";
import { DetailRow, PageHeader } from "@/components/ui/page";
import { PageTabs } from "@/components/ui/tabs";
import { Badge, LinkButton, Num } from "@/components/ui/primitives";
import { DataTable, type Column, type RowGroup } from "@/components/ui/table";
import { Drawer, DrawerSection } from "@/components/ui/drawer";
import { IconPlus } from "@/components/ui/icons";
import { useCan } from "@/components/app/member-context";

export interface QuoteRow {
  quote: Quote;
  state: QuoteState;
  customerName: string;
  /** Who sold it; empty on old records. */
  sellerName: string;
  total: number;
  lineNames: string[];
}

export function QuotesClient({ rows, currency, locale }: { rows: QuoteRow[]; currency: CurrencyCode; locale: Locale }) {
  const t = useT();
  const canCreate = useCan("invoices", "draft");
  const [open, setOpen] = useState<QuoteRow | null>(null);
  const money = (n: number) => formatMoney(n, currency, locale);
  const waiting = useMemo(
    () => rows.filter((r) => r.state === "sent").reduce((s, r) => s + r.total, 0),
    [rows],
  );

  const groups: RowGroup[] = QUOTE_STATES.map((s) => ({ key: s, label: t(quoteKey(s)), tone: QUOTE_TONE[s] }));

  const columns: Column<QuoteRow>[] = [
    {
      key: "customer",
      header: t("label.customer"),
      sort: (r) => r.customerName,
      search: (r) => `${r.customerName} ${r.quote.number}`,
      render: (r) => <bdi>{r.customerName}</bdi>,
    },
    {
      key: "number",
      header: t("label.number"),
      width: "140px",
      phone: "meta",
      sort: (r) => r.quote.number,
      render: (r) => <Num className="text-muted text-2xs">{r.quote.number}</Num>,
    },
    {
      key: "date",
      header: t("label.date"),
      width: "120px",
      sort: (r) => r.quote.date,
      render: (r) => <Num className="text-muted text-2xs">{formatDate(r.quote.date, locale)}</Num>,
    },
    {
      key: "until",
      header: t("label.validUntil"),
      width: "130px",
      phone: "meta",
      sort: (r) => r.quote.validUntil,
      render: (r) => (
        <Num className={r.state === "expired" ? "text-warn text-2xs" : "text-muted text-2xs"}>
          {formatDate(r.quote.validUntil, locale)}
        </Num>
      ),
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
      width: "140px",
      phone: "value",
      sort: (r) => r.total,
      render: (r) => <Num className="font-semibold">{money(r.total)}</Num>,
    },
  ];

  const create = canCreate && (
    <LinkButton href="/quotes/new" variant="primary">
      <IconPlus size={18} />
      {t("quote.new")}
    </LinkButton>
  );

  return (
    <>
      <PageHeader
        title={t("quote.title")}
        subtitle={
          <>
            {t("quote.lead")} <Num className="font-semibold text-ink">{money(waiting)}</Num>
          </>
        }
      />
      <PageTabs tabs={SALES_TABS.map((x) => ({ href: x.href, label: t(x.labelKey) }))} />

      <DataTable
        exportName={t("nav.quotes")}
        rows={rows}
        columns={columns}
        rowKey={(r) => r.quote.id}
        onRowClick={setOpen}
        selectedKey={open?.quote.id}
        avatar={(r) => r.customerName}
        groups={groups}
        groupOf={(r) => r.state}
        folded={["declined"]}
        action={create}
        emptyTitle={t("quote.empty")}
        emptyAction={create}
      />

      <Drawer
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open?.quote.number ?? ""}
        meta={open?.customerName}
        badge={open && <Badge tone={QUOTE_TONE[open.state]}>{t(quoteKey(open.state))}</Badge>}
        footer={
          open && (
            <LinkButton href={`/quotes/${open.quote.id}`} variant="primary" className="w-full">
              {t("action.openFull")}
            </LinkButton>
          )
        }
      >
        {open && (
          <>
            <DrawerSection>
              <DetailRow label={t("label.date")}>
                <Num>{formatDate(open.quote.date, locale)}</Num>
              </DetailRow>
              <DetailRow label={t("label.validUntil")}>
                <Num>{formatDate(open.quote.validUntil, locale)}</Num>
              </DetailRow>
              <DetailRow label={t("label.total")}>
                <Num className="font-semibold">{money(open.total)}</Num>
              </DetailRow>
            </DrawerSection>
            <DrawerSection title={t("label.lines")}>
              {open.quote.lines.map((line, i) => (
                <DetailRow key={line.id} label={open.lineNames[i] || "—"}>
                  <Num>
                    {line.qty} × {formatMoney(line.unitPrice, open.quote.currency, locale)}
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
