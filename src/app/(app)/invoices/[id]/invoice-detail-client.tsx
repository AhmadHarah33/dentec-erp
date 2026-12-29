"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  Party,
  Payment,
  SalesInvoice,
  Settings,
} from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n";
import { INVOICE_TONE, invoiceKey } from "@/lib/labels";
import { computeTotals, formatMoney, formatNumber, round2, toBase } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import {
  issueInvoice,
  voidInvoice,
  deleteInvoice,
} from "@/app/actions/sales";
import { PageHeader, DetailRow, EmptyState } from "@/components/ui/page";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Num,
  Textarea,
} from "@/components/ui/primitives";
import { Modal, Confirm } from "@/components/ui/modal";
import { IconPrint } from "@/components/ui/icons";
import { LinkButton } from "@/components/ui/primitives";
import { DownloadPdfButton } from "@/components/app/download-pdf";
import { InvoiceBilling } from "@/components/app/invoice-billing";
import type { MoneyForms } from "@/lib/money-forms";
import { useMoneyWindows } from "@/components/app/money-windows";
import { useOpenFromUrl } from "@/lib/use-open-from-url";
import { DocumentLines, TotalRow } from "@/components/app/document-lines";
import { useCan } from "@/components/app/member-context";
import { RecordHistory } from "@/components/app/record-history";

interface LineItem {
  id: string;
  name: string;
  sku: string;
  unit: string;
  tracksSerial: boolean;
}

export function InvoiceDetailClient({
  invoice,
  customer,
  warehouseName,
  sellerName,
  forms,
  lineItems,
  payments,
  paid,
  quote,
  settings,
  locale,
}: {
  invoice: SalesInvoice;
  customer: Party | null;
  warehouseName: string;
  sellerName: string;
  forms: MoneyForms;
  lineItems: LineItem[];
  payments: Payment[];
  paid: number;
  /** The quote it was made from. */
  quote?: { id: string; number: string };
  settings: Settings;
  locale: string;
}) {
  const t = useT();
  // Sales may draft and issue; voiding needs full invoice rights; taking
  // money is a finance action. The server checks each again.
  const canDraft = useCan("invoices", "draft");
  const canIssue = useCan("invoices", "limited");
  const canVoid = useCan("invoices", "edit");
  const canPay = useCan("finance", "edit");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const [confirming, setConfirming] = useState<"issue" | "void" | "delete" | null>(null);
  // Serial-tracked lines need their serials before the invoice can be issued.
  const trackedLines = invoice.lines.filter((l) => lineItems.find((x) => x.id === l.id)?.tracksSerial);
  const [serialsOpen, setSerialsOpen] = useState(false);
  const [serialText, setSerialText] = useState<Record<string, string>>({});
  const parseSerials = (text: string) =>
    text.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
  function startIssue() {
    if (trackedLines.length > 0) {
      setError(null);
      setSerialsOpen(true);
    } else {
      setConfirming("issue");
    }
  }
  function submitSerials() {
    const serials = Object.fromEntries(trackedLines.map((l) => [l.id, parseSerials(serialText[l.id] ?? "")]));
    setError(null);
    startTransition(async () => {
      const result = await issueInvoice(invoice.id, serials);
      if (result.ok) {
        setSerialsOpen(false);
        router.refresh();
      } else {
        // Stay open: what was typed is still there to correct.
        setError(t(result.errorKey as MessageKey) + (result.detail ? ` — ${result.detail}` : ""));
      }
    });
  }
  const [error, setError] = useState<string | null>(null);

  const base = settings.baseCurrency;
  const totals = useMemo(
    () => computeTotals(invoice.lines, invoice.discountKind, invoice.discountValue),
    [invoice],
  );

  const money = (n: number) => formatMoney(n, invoice.currency, locale);
  const baseMoney = (n: number) => formatMoney(n, base, locale);

  const totalBase = toBase(totals.total, invoice.fxRate);
  const outstanding = round2(Math.max(totalBase - paid, 0));
  const isDraft = invoice.status === "draft";
  const isVoid = invoice.status === "void";
  const settled = invoice.status === "paid";

  const { openPayment, windows } = useMoneyWindows(forms);
  // Opens on what is still owed, in the invoice's own currency; the window converts it to any other.
  const takePayment = () =>
    openPayment(
      null,
      {
        direction: "in",
        partyType: "customer",
        partyId: invoice.customerId,
        invoiceId: invoice.id,
        currency: invoice.currency,
        fxRate: invoice.fxRate,
        amount: round2(outstanding / (invoice.fxRate || 1)),
      },
      true,
    );

  // "Record payment" on the home page lands here with the form open.
  useOpenFromUrl("payment", () => {
    if (!isDraft && !isVoid && !settled && canPay) takePayment();
  });

  function run(action: () => Promise<{ ok: boolean; errorKey?: string; detail?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        setConfirming(null);
      } else {
        setError(
          t(result.errorKey as MessageKey) + (result.detail ? ` — ${result.detail}` : ""),
        );
      }
    });
  }

  return (
    <>
      {/* Screen chrome — excluded from print by `no-print`. */}
      <PageHeader
        title={invoice.number}
        back={{ href: "/invoices", label: t("nav.sales") }}
        subtitle={`${customer?.name ?? "—"} · ${formatDate(invoice.date, locale)}`}
        badge={<Badge tone={INVOICE_TONE[invoice.status]}>{t(invoiceKey(invoice.status))}</Badge>}
        actions={
          <>
            <Button onClick={() => window.print()}>
              <IconPrint />
              {t("action.print")}
            </Button>
            <DownloadPdfButton kind="invoices" id={invoice.id} />
            {isDraft && canDraft && (
              <Button variant="danger" onClick={() => setConfirming("delete")}>
                {t("action.delete")}
              </Button>
            )}
            {isDraft && canDraft && <LinkButton href={`/invoices/${invoice.id}/edit`}>{t("action.edit")}</LinkButton>}
            {isDraft && canIssue && (
              <Button variant="primary" onClick={startIssue}>
                {t("action.issue")}
              </Button>
            )}
            {!isDraft && !isVoid && !settled && canPay && (
              <Button variant="primary" onClick={takePayment}>
                {t("action.recordPayment")}
              </Button>
            )}
            {!isDraft && !isVoid && canVoid && (
              <Button variant="danger" onClick={() => setConfirming("void")}>
                {t("action.void")}
              </Button>
            )}
          </>
        }
      />

      {isDraft && canDraft && !canIssue && (
        <p className="text-xs text-muted bg-sunken rounded-sm px-4 py-3 mb-4 no-print">{t("invoice.waitsIssue")}</p>
      )}

      {error && (
        <p className="text-2xs text-danger border border-danger-soft bg-danger-soft rounded-sm p-2 mb-4 no-print">
          {error}
        </p>
      )}

      {/* ---- The document itself. This is what prints. ---- */}
      <div className="print-doc">
        {/* Letterhead: only on paper, where there is no app chrome to say who we are. */}
        <div className="hidden print:block mb-6">
          <div className="flex items-start justify-between gap-6 pb-3 border-b border-line-strong">
            <div>
              <h1 className="text-base font-semibold">{settings.companyName}</h1>
              <p className="text-2xs text-muted mt-1 leading-relaxed">
                {settings.address}
                <br />
                {settings.phone} · {settings.email}
                <br />
                {t("label.taxNumber")}: {settings.taxNumber}
              </p>
            </div>
            <div className="text-end">
              <h2 className="text-sm font-semibold">{t("print.invoice")}</h2>
              <p className="text-2xs text-muted mt-1 leading-relaxed">
                {t("print.invoiceNo")}: <span className="num">{invoice.number}</span>
                <br />
                {t("print.issuedOn")}: <span className="num">{formatDate(invoice.date, locale)}</span>
                <br />
                {t("print.dueOn")}: <span className="num">{formatDate(invoice.dueDate, locale)}</span>
              </p>
            </div>
          </div>
          {customer && (
            <div className="mt-4">
              <p className="text-2xs text-muted">{t("print.billTo")}</p>
              <p className="text-xs font-medium mt-0.5">{customer.name}</p>
              <p className="text-2xs text-muted leading-relaxed">
                {[customer.address, customer.city].filter(Boolean).join(locale === "ar" ? "، " : ", ")}
                {customer.phone && (
                  <>
                    <br />
                    <span className="num">{customer.phone}</span>
                  </>
                )}
                {customer.taxNumber && (
                  <>
                    <br />
                    {t("label.taxNumber")}: <span className="num">{customer.taxNumber}</span>
                  </>
                )}
              </p>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start print:block">
          <div className="min-w-0 flex flex-col gap-4">
            <Card className="print:border-0">
              <div className="print:hidden">
                <CardHeader title={t("label.lines")} />
              </div>

              <DocumentLines
                doc={invoice}
                names={invoice.lines.map((l) => {
                  const known = lineItems.find((x) => x.id === l.id);
                  return { name: known?.name ?? l.description, sku: known?.sku ?? "" };
                })}
                base={base}
              >
                {!isDraft && !isVoid && (
                  <>
                    <TotalRow label={t("label.paid")} className="text-success">
                      {baseMoney(paid)}
                    </TotalRow>
                    <TotalRow
                      label={t("label.balance")}
                      className={outstanding > 0.005 ? "text-danger font-semibold" : undefined}
                    >
                      {baseMoney(outstanding)}
                    </TotalRow>
                  </>
                )}
              </DocumentLines>
            </Card>

            {/* Signature strip — paper only. */}
            <div className="hidden print:flex justify-between items-end pt-10">
              <p className="text-2xs text-muted">{t("print.thanks")}</p>
              <div className="text-2xs text-muted border-t border-line-strong pt-1 w-48 text-center">
                {t("print.signature")}
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-4 no-print">
            <Card>
              <CardHeader
                title={t("page.accounting.payments")}
                meta={String(payments.length)}
              />
              {payments.length === 0 ? (
                <EmptyState compact title={t("empty.payments")} />
              ) : (
                <table className="w-full text-xs">
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id} className="hairline-b last:border-b-0">
                        <td className="h-10 px-3 text-muted w-24">
                          <Num className="text-2xs">{formatDate(p.date, locale)}</Num>
                        </td>
                        <td className="h-10 px-3">
                          {t(`method.${p.method}` as MessageKey)}
                          {p.reference && (
                            <span className="ms-2"><Num className="text-2xs text-faint">{p.reference}</Num></span>
                          )}
                        </td>
                        <td className="h-10 px-3 text-end">
                          <Num className="text-accent font-medium">
                            {formatMoney(p.amount, p.currency, locale)}
                          </Num>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>

            <Card>
              <CardHeader title={t("label.details")} />
              <div className="px-3 py-1 divide-y divide-line">
                <DetailRow label={t("label.customer")}>
                  {customer ? (
                    <Link href={`/customers/${customer.id}`} className="hover:text-accent">
                      {customer.name}
                    </Link>
                  ) : (
                    "—"
                  )}
                </DetailRow>
                {quote && (
                  <DetailRow label={t("quote.fromQuote")}>
                    <Link href={`/quotes/${quote.id}`} className="hover:text-accent">
                      <Num>{quote.number}</Num>
                    </Link>
                  </DetailRow>
                )}
                {sellerName && (
                  <DetailRow label={t("label.seller")}>
                    <bdi>{sellerName}</bdi>
                  </DetailRow>
                )}
                <DetailRow label={t("label.warehouse")}>{warehouseName}</DetailRow>
                <DetailRow label={t("label.date")}>
                  <Num>{formatDate(invoice.date, locale)}</Num>
                </DetailRow>
                <DetailRow label={t("label.dueDate")}>
                  <Num>{formatDate(invoice.dueDate, locale)}</Num>
                </DetailRow>
                <DetailRow label={t("label.currency")}>{t(`cur.${invoice.currency}`)}</DetailRow>
              </div>
            </Card>

            <InvoiceBilling invoice={invoice} customer={customer} />
          </div>
        </div>
      </div>

      <RecordHistory collection="salesInvoices" id={invoice.id} area="invoices" />

      <Modal
        open={serialsOpen}
        onClose={() => setSerialsOpen(false)}
        title={t("serial.modalTitle")}
        description={t("serial.modalHint")}
        footer={
          <>
            <Button onClick={() => setSerialsOpen(false)} disabled={pending}>
              {t("action.cancel")}
            </Button>
            <Button variant="primary" onClick={submitSerials} disabled={pending}>
              {t("action.issue")}
            </Button>
          </>
        }
      >
        {error && (
          <p className="text-2xs text-danger border border-danger-soft bg-danger-soft rounded-sm p-2 mb-3">{error}</p>
        )}
        <div className="space-y-4">
          {trackedLines.map((line) => {
            const info = lineItems.find((x) => x.id === line.id);
            return (
              <Field
                key={line.id}
                label={`${info?.name ?? ""} · ${info?.sku ?? ""}`}
                hint={t("serial.perLine", { qty: line.qty })}
              >
                <Textarea
                  dir="ltr"
                  rows={Math.min(Math.max(line.qty, 2), 6)}
                  value={serialText[line.id] ?? ""}
                  onChange={(e) => setSerialText({ ...serialText, [line.id]: e.target.value })}
                />
              </Field>
            );
          })}
        </div>
      </Modal>

      <Confirm
        open={confirming !== null}
        onClose={() => setConfirming(null)}
        onConfirm={() => {
          if (confirming === "delete") {
            // A draft has moved no stock and taken no payment, so it can go
            // outright; there is nothing left to show, so leave the page.
            setError(null);
            startTransition(async () => {
              const result = await deleteInvoice(invoice.id);
              if (result.ok) router.push("/invoices");
              else setError(t(result.errorKey as MessageKey));
            });
            return;
          }
          run(() =>
            confirming === "issue" ? issueInvoice(invoice.id) : voidInvoice(invoice.id),
          );
        }}
        title={
          confirming === "issue"
            ? t("action.issue")
            : confirming === "delete"
              ? t("action.delete")
              : t("action.void")
        }
        message={
          error ??
          (confirming === "issue"
            ? t("msg.confirmIssue")
            : confirming === "delete"
              ? t("msg.confirmDeleteHint")
              : t("msg.confirmVoid"))
        }
        confirmLabel={
          confirming === "issue"
            ? t("action.issue")
            : confirming === "delete"
              ? t("action.delete")
              : t("action.void")
        }
        tone={confirming === "issue" ? "primary" : "danger"}
        pending={pending}
      />

      {windows}
    </>
  );
}
