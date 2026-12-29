"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type {
  Party,
  Payment,
  PaymentMethod,
  SalesInvoice,
  Settings,
} from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n";
import { INVOICE_TONE, invoiceKey, PAYMENT_METHODS } from "@/lib/labels";
import { computeTotals, formatMoney, formatNumber, round2, toBase } from "@/lib/money";
import { formatDate, today } from "@/lib/dates";
import {
  issueInvoice,
  voidInvoice,
  deleteInvoice,
  recordInvoicePayment,
} from "@/app/actions/sales";
import { PageHeader, DetailRow, EmptyState } from "@/components/ui/page";
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Num,
  NumberInput,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { Modal, Confirm } from "@/components/ui/modal";
import { IconPrint } from "@/components/ui/icons";
import { DownloadPdfButton } from "@/components/app/download-pdf";
import { InvoiceBilling } from "@/components/app/invoice-billing";
import { DateInput } from "@/components/ui/date-input";
import { useOpenFromUrl } from "@/lib/use-open-from-url";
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
  const canDraft = useCan("invoices", "limited");
  const canVoid = useCan("invoices", "edit");
  const canPay = useCan("finance", "edit");
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const [confirming, setConfirming] = useState<"issue" | "void" | "delete" | null>(null);
  const [paying, setPaying] = useState(false);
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

  const [payForm, setPayForm] = useState({
    date: today(),
    // Default to clearing the balance — the common case at the counter.
    amount: round2(outstanding / (invoice.fxRate || 1)),
    method: "cash" as PaymentMethod,
    reference: "",
    note: "",
  });

  // "Record payment" on the home page lands here with the form open.
  useOpenFromUrl("payment", () => {
    if (!isDraft && !isVoid && !settled && canPay) setPaying(true);
  });

  function run(action: () => Promise<{ ok: boolean; errorKey?: string; detail?: string }>) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        setConfirming(null);
        setPaying(false);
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
            {isDraft && canDraft && (
              <Button variant="primary" onClick={startIssue}>
                {t("action.issue")}
              </Button>
            )}
            {!isDraft && !isVoid && !settled && canPay && (
              <Button variant="primary" onClick={() => setPaying(true)}>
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

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 print:block">
          <div className="lg:col-span-2 min-w-0 flex flex-col gap-4">
            <Card className="print:border-0">
              <div className="print:hidden">
                <CardHeader
                  title={t("label.lines")}
                  meta={t("msg.rowsCount", { n: invoice.lines.length })}
                  action={
                    isDraft && canDraft ? (
                      <Link
                        href={`/invoices/${invoice.id}/edit`}
                        className="text-2xs text-accent hover:underline"
                      >
                        {t("action.edit")}
                      </Link>
                    ) : undefined
                  }
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="hairline-b bg-sunken/60 print:bg-transparent text-2xs text-muted">
                      <th className="h-10 px-3 text-start font-medium w-8">#</th>
                      <th className="h-10 px-3 text-start font-medium">{t("label.name")}</th>
                      <th className="h-10 px-3 text-end font-medium w-16">{t("label.qty")}</th>
                      <th className="h-10 px-3 text-end font-medium w-28">
                        {t("label.unitPrice")}
                      </th>
                      <th className="h-10 px-3 text-end font-medium w-16">
                        {t("label.discount")}
                      </th>
                      <th className="h-10 px-3 text-end font-medium w-16">{t("label.tax")}</th>
                      <th className="h-10 px-3 text-end font-medium w-28">
                        {t("label.lineTotal")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoice.lines.map((line, index) => {
                      const meta = lineItems.find((l) => l.id === line.id);
                      const lineTotal = totals.lines[index];
                      return (
                        <tr key={line.id} className="hairline-b last:border-b-0">
                          <td className="h-11 px-3 text-faint">
                            <Num>{index + 1}</Num>
                          </td>
                          <td className="h-11 px-3">
                            {meta?.name ?? line.description}
                            {meta?.sku && (
                              <span className="ms-2"><Num className="text-2xs text-faint">{meta.sku}</Num></span>
                            )}
                          </td>
                          <td className="h-11 px-3 text-end">
                            <Num>{formatNumber(line.qty, locale)}</Num>
                          </td>
                          <td className="h-11 px-3 text-end">
                            <Num>{money(line.unitPrice)}</Num>
                          </td>
                          <td className="h-11 px-3 text-end text-muted">
                            <Num>
                              {line.discountPercent ? `${line.discountPercent}%` : "—"}
                            </Num>
                          </td>
                          <td className="h-11 px-3 text-end text-muted">
                            <Num>{line.taxRate ? `${line.taxRate}%` : "—"}</Num>
                          </td>
                          <td className="h-11 px-3 text-end">
                            <Num className="font-medium">{money(lineTotal?.total ?? 0)}</Num>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Totals sit under the lines on paper, where a sidebar cannot follow. */}
              <div className="flex justify-end p-3 hairline-t">
                <dl className="w-56 flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs">
                    <dt className="text-muted">{t("label.subtotal")}</dt>
                    <dd><Num>{money(totals.subtotal)}</Num></dd>
                  </div>
                  {totals.discount > 0 && (
                    <div className="flex justify-between text-xs">
                      <dt className="text-muted">{t("label.discount")}</dt>
                      <dd><Num>−{money(totals.discount)}</Num></dd>
                    </div>
                  )}
                  <div className="flex justify-between text-xs">
                    <dt className="text-muted">{t("label.net")}</dt>
                    <dd><Num>{money(totals.net)}</Num></dd>
                  </div>
                  <div className="flex justify-between text-xs">
                    <dt className="text-muted">{t("label.tax")}</dt>
                    <dd><Num>{money(totals.tax)}</Num></dd>
                  </div>
                  <div className="flex justify-between pt-1.5 hairline-t">
                    <dt className="text-xs font-semibold">{t("label.total")}</dt>
                    <dd><Num className="text-sm font-semibold">{money(totals.total)}</Num></dd>
                  </div>
                  {invoice.currency !== base && (
                    <div className="flex justify-between text-2xs text-faint">
                      <dt>{base}</dt>
                      <dd><Num>{baseMoney(totalBase)}</Num></dd>
                    </div>
                  )}
                  {!isDraft && !isVoid && (
                    <>
                      <div className="flex justify-between text-xs">
                        <dt className="text-muted">{t("label.paid")}</dt>
                        <dd><Num className="text-accent">{baseMoney(paid)}</Num></dd>
                      </div>
                      <div className="flex justify-between text-xs">
                        <dt className="text-muted">{t("label.balance")}</dt>
                        <dd>
                          <Num className={outstanding > 0.005 ? "text-danger font-medium" : ""}>
                            {baseMoney(outstanding)}
                          </Num>
                        </dd>
                      </div>
                    </>
                  )}
                </dl>
              </div>

              {invoice.notes && (
                <div className="px-3 pb-3">
                  <p className="text-2xs text-muted leading-relaxed">{invoice.notes}</p>
                </div>
              )}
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
            <InvoiceBilling invoice={invoice} customer={customer} />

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
                <DetailRow label={t("label.warehouse")}>{warehouseName}</DetailRow>
                <DetailRow label={t("label.date")}>
                  <Num>{formatDate(invoice.date, locale)}</Num>
                </DetailRow>
                <DetailRow label={t("label.dueDate")}>
                  <Num>{formatDate(invoice.dueDate, locale)}</Num>
                </DetailRow>
                <DetailRow label={t("label.currency")}>
                  <Num>
                    {invoice.currency}
                    {invoice.currency !== base ? ` · ${invoice.fxRate}` : ""}
                  </Num>
                </DetailRow>
                <DetailRow label={t("label.status")}>
                  <Badge tone={INVOICE_TONE[invoice.status]}>
                    {t(invoiceKey(invoice.status))}
                  </Badge>
                </DetailRow>
              </div>
            </Card>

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

      <Modal
        open={paying}
        onClose={() => setPaying(false)}
        title={t("action.recordPayment")}
        description={invoice.number}
        footer={
          <>
            <Button variant="ghost" onClick={() => setPaying(false)} disabled={pending}>
              {t("action.cancel")}
            </Button>
            <Button
              variant="primary"
              disabled={pending}
              onClick={() =>
                run(() =>
                  recordInvoicePayment({
                    invoiceId: invoice.id,
                    date: payForm.date,
                    amount: payForm.amount,
                    method: payForm.method,
                    reference: payForm.reference,
                    note: payForm.note,
                  }),
                )
              }
            >
              {t("action.save")}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label={t("label.date")}>
            <DateInput
              value={payForm.date}
              onChange={(v) => setPayForm({ ...payForm, date: v })}
            />
          </Field>
          <Field
            label={`${t("label.amount")} (${invoice.currency})`}
            hint={`${t("label.balance")} ${baseMoney(outstanding)}`}
          >
            <NumberInput
              value={payForm.amount}
              min={0}
              step="0.01"
              onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })}
            />
          </Field>
          <Field label={t("label.method")}>
            <Select
              value={payForm.method}
              onChange={(e) =>
                setPayForm({ ...payForm, method: e.target.value as PaymentMethod })
              }
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {t(`method.${m}` as MessageKey)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("label.reference")}>
            <Input
              value={payForm.reference}
              onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })}
            />
          </Field>
          <Field label={t("label.notes")} className="sm:col-span-2">
            <Input
              value={payForm.note}
              onChange={(e) => setPayForm({ ...payForm, note: e.target.value })}
            />
          </Field>
        </div>
        {error && <p className="text-2xs text-danger mt-3">{error}</p>}
      </Modal>
    </>
  );
}
