"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { deleteQuote, invoiceQuote, setQuoteStatus } from "@/app/actions/quotes";
import type { Quote } from "@/lib/data/types";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/i18n/context";
import { formatDate } from "@/lib/dates";
import { QUOTE_TONE, quoteKey } from "@/lib/labels";
import { computeTotals, formatMoney, formatNumber } from "@/lib/money";
import { isOpen, type QuoteState } from "@/lib/quotes";
import { DetailRow, PageHeader } from "@/components/ui/page";
import { Badge, Button, Card, CardHeader, LinkButton, Num } from "@/components/ui/primitives";
import { Confirm } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { DownloadPdfButton, SharePdfButton } from "@/components/app/download-pdf";
import { RecordHistory } from "@/components/app/record-history";
import { useCan } from "@/components/app/member-context";

type Outcome<T> = { ok: true; data: T } | { ok: false; errorKey: MessageKey; detail?: string };

export function QuoteDetailClient({
  quote,
  state,
  sellerName,
  customer,
  invoice,
  lineNames,
}: {
  quote: Quote;
  state: QuoteState;
  sellerName: string;
  customer?: { id: string; name: string; phone: string };
  invoice?: { id: string; number: string };
  /** In line order. */
  lineNames: { name: string; sku: string }[];
}) {
  const { t, locale } = useLocale();
  const canEdit = useCan("invoices", "draft");
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<"invoice" | "delete" | null>(null);

  const totals = useMemo(() => computeTotals(quote.lines, quote.discountKind, quote.discountValue), [quote]);
  const money = (n: number) => formatMoney(n, quote.currency, locale);
  const open = isOpen(quote);

  function run<T>(action: () => Promise<Outcome<T>>, done?: (data: T) => void) {
    startTransition(async () => {
      const result = await action();
      setConfirming(null);
      if (result.ok) done?.(result.data);
      else toast(t(result.errorKey) + (result.detail ? ` — ${result.detail}` : ""), "danger");
    });
  }
  const mark = (status: "draft" | "sent" | "declined") => run(() => setQuoteStatus(quote.id, status));

  const figures = [
    { label: t("label.subtotal"), value: totals.subtotal, show: true },
    { label: t("label.discount"), value: -totals.discount, show: totals.discount > 0 },
    { label: t("label.tax"), value: totals.tax, show: totals.tax > 0 },
  ];

  return (
    <>
      <PageHeader
        title={quote.number}
        back={{ href: "/quotes", label: t("nav.quotes") }}
        subtitle={customer && <bdi>{customer.name}</bdi>}
        badge={<Badge tone={QUOTE_TONE[state]}>{t(quoteKey(state))}</Badge>}
        actions={
          <>
            {canEdit && open && (
              <Button
                variant="primary"
                disabled={pending}
                onClick={() => setConfirming("invoice")}
                className="max-sm:w-full"
              >
                {t("quote.toInvoice")}
              </Button>
            )}
            {invoice && (
              <LinkButton href={`/invoices/${invoice.id}`} variant="primary" className="max-sm:w-full">
                {t("quote.openInvoice")} <Num>{invoice.number}</Num>
              </LinkButton>
            )}
            <SharePdfButton
              url={`/api/quotes/${quote.id}/pdf`}
              name={quote.number}
              onShared={() => quote.status === "draft" && canEdit && mark("sent")}
            />
            <DownloadPdfButton kind="quotes" id={quote.id} />
            <LinkButton href={`/print/quote/${quote.id}`} target="_blank" prefetch={false}>
              {t("quote.preview")}
            </LinkButton>
          </>
        }
      />

      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
        <Card>
          <CardHeader title={t("label.lines")} meta={t("msg.rowsCount", { n: quote.lines.length })} />
          <ul className="px-4">
            {quote.lines.map((line, i) => (
              <li key={line.id} className="flex items-start gap-4 py-3 hairline-b text-xs">
                <span className="flex-1 min-w-0">
                  <span className="block font-medium">
                    <bdi>{lineNames[i]?.name || "—"}</bdi>
                  </span>
                  <span className="block text-2xs text-muted">
                    <Num>
                      {formatNumber(line.qty, locale)} × {money(line.unitPrice)}
                    </Num>
                    {line.discountPercent > 0 && (
                      <>
                        {" "}
                        {t("label.discount")} <Num>{line.discountPercent}%</Num>
                      </>
                    )}
                  </span>
                  {lineNames[i]?.sku && <Num className="text-2xs text-faint">{lineNames[i].sku}</Num>}
                </span>
                <Num className="font-semibold">{money(totals.lines[i]?.total ?? 0)}</Num>
              </li>
            ))}
          </ul>
          <dl className="ms-auto sm:w-72 px-4 py-3 text-xs grid gap-1.5">
            {figures
              .filter((f) => f.show)
              .map((f) => (
                <div key={f.label} className="flex justify-between gap-4">
                  <dt className="text-muted">{f.label}</dt>
                  <dd>
                    <Num>{money(f.value)}</Num>
                  </dd>
                </div>
              ))}
            <div className="flex justify-between gap-4 pt-2 hairline-t font-semibold">
              <dt>{t("label.total")}</dt>
              <dd>
                <Num className="text-base">{money(totals.total)}</Num>
              </dd>
            </div>
          </dl>
          {quote.notes && (
            <p className="px-4 pb-4 text-2xs text-muted whitespace-pre-line">
              <bdi>{quote.notes}</bdi>
            </p>
          )}
        </Card>

        <div className="grid gap-4">
          <Card>
            <CardHeader title={t("quote.answer")} />
            <div className="p-4 grid gap-3">
              <p className="text-xs">{t(`quote.h.${state}`)}</p>
              {canEdit && quote.status !== "accepted" && (
                <div className="flex flex-wrap gap-2">
                  {quote.status === "draft" && (
                    <Button disabled={pending} onClick={() => mark("sent")}>
                      {t("quote.markSent")}
                    </Button>
                  )}
                  {quote.status === "sent" && (
                    <Button disabled={pending} onClick={() => mark("declined")}>
                      {t("quote.markDeclined")}
                    </Button>
                  )}
                  {quote.status === "declined" && (
                    <Button disabled={pending} onClick={() => mark("draft")}>
                      {t("quote.reopen")}
                    </Button>
                  )}
                  {open && <LinkButton href={`/quotes/${quote.id}/edit`}>{t("action.edit")}</LinkButton>}
                  <Button variant="danger" disabled={pending} onClick={() => setConfirming("delete")}>
                    {t("action.delete")}
                  </Button>
                </div>
              )}
              {canEdit && quote.status === "sent" && <p className="text-2xs text-muted">{t("quote.editHint")}</p>}
            </div>
          </Card>

          <Card>
            <CardHeader title={t("label.details")} />
            <div className="px-4 py-1 divide-y divide-line">
              {customer && (
                <DetailRow label={t("label.customer")}>
                  <Link href={`/customers/${customer.id}`} className="hover:text-accent max-md:min-h-11 inline-flex items-center">
                    <bdi>{customer.name}</bdi>
                  </Link>
                </DetailRow>
              )}
              {customer?.phone && (
                <DetailRow label={t("label.phone")}>
                  <a href={`tel:${customer.phone.replace(/[^+\d]/g, "")}`} className="hover:text-accent max-md:min-h-11 inline-flex items-center">
                    <Num>{customer.phone}</Num>
                  </a>
                </DetailRow>
              )}
              {sellerName && (
                <DetailRow label={t("label.seller")}>
                  <bdi>{sellerName}</bdi>
                </DetailRow>
              )}
              <DetailRow label={t("label.date")}>
                <Num>{formatDate(quote.date, locale)}</Num>
              </DetailRow>
              <DetailRow label={t("label.validUntil")}>
                <Num className={state === "expired" ? "text-warn font-semibold" : undefined}>
                  {formatDate(quote.validUntil, locale)}
                </Num>
              </DetailRow>
            </div>
          </Card>
        </div>
      </div>

      <RecordHistory collection="quotes" id={quote.id} area="invoices" />

      <Confirm
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        onConfirm={() =>
          confirming === "delete"
            ? run(() => deleteQuote(quote.id), () => router.push("/quotes"))
            : run(() => invoiceQuote(quote.id), (id) => router.push(`/invoices/${id}`))
        }
        title={t(confirming === "delete" ? "action.delete" : "quote.toInvoice")}
        message={
          confirming === "delete"
            ? t("msg.confirmDeleteHint")
            : [state === "expired" && t("quote.toInvoiceLate"), t("quote.toInvoiceHint")].filter(Boolean).join(" ")
        }
        confirmLabel={t(confirming === "delete" ? "action.delete" : "quote.toInvoice")}
        tone={confirming === "delete" ? "danger" : "primary"}
        pending={pending}
      />
    </>
  );
}
