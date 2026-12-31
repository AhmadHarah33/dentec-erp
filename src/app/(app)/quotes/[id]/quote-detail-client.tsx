"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteQuote, invoiceQuote, setQuoteStatus } from "@/app/actions/quotes";
import type { CurrencyCode, Quote } from "@/lib/data/types";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/i18n/context";
import { formatDate } from "@/lib/dates";
import { QUOTE_TONE, quoteKey } from "@/lib/labels";
import { isOpen, type QuoteState } from "@/lib/quotes";
import { DetailRow, PageHeader } from "@/components/ui/page";
import { Badge, Button, Card, CardHeader, LinkButton, Num } from "@/components/ui/primitives";
import { Confirm } from "@/components/ui/modal";
import { useToast } from "@/components/ui/toast";
import { DownloadPdfButton, SharePdfButton } from "@/components/app/download-pdf";
import { RecordHistory } from "@/components/app/record-history";
import { DocumentLines, type LineName } from "@/components/app/document-lines";
import { useCan } from "@/components/app/member-context";

type Outcome<T> = { ok: true; data: T } | { ok: false; errorKey: MessageKey; detail?: string };

export function QuoteDetailClient({
  quote,
  state,
  sellerName,
  customer,
  invoice,
  lineNames,
  base,
}: {
  quote: Quote;
  state: QuoteState;
  sellerName: string;
  customer?: { id: string; name: string; phone: string };
  invoice?: { id: string; number: string };
  /** In line order. */
  lineNames: LineName[];
  base: CurrencyCode;
}) {
  const { t, locale } = useLocale();
  const canEdit = useCan("invoices", "draft");
  const router = useRouter();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  const [confirming, setConfirming] = useState<"invoice" | "delete" | null>(null);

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
          <CardHeader title={t("label.lines")} />
          <DocumentLines doc={quote} names={lineNames} base={base} />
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
