"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type {
  CurrencyCode,
  DiscountKind,
  DocumentLine,
  Item,
  Settings,
  Warehouse,
} from "@/lib/data/types";
import { useT } from "@/lib/i18n/context";
import type { MessageKey } from "@/lib/i18n";
import { localName } from "@/lib/labels";
import { computeTotals, formatMoney, formatNumber, rateFor, toBase } from "@/lib/money";
import type { EditorDoc } from "@/lib/doc-defaults";
import { saveInvoice } from "@/app/actions/sales";
import { saveQuote } from "@/app/actions/quotes";
import { saveOrder } from "@/app/actions/purchasing";
import { PageHeader } from "@/components/ui/page";
import {
  Button,
  Field,
  Input,
  Num,
  NumberInput,
  Select,
  Textarea,
} from "@/components/ui/primitives";
import { Picker } from "@/components/ui/picker";
import { cn } from "@/lib/cn";
import { IconChevronDown, IconClose, IconPlus } from "@/components/ui/icons";
import { DateInput } from "@/components/ui/date-input";
import { RateField } from "@/components/app/rate-field";
import { useToast } from "@/components/ui/toast";

interface Props {
  kind: "sales" | "purchase" | "quote";
  docId: string | null;
  initial: EditorDoc;
  parties: { id: string; name: string }[];
  items: Item[];
  warehouses: Warehouse[];
  settings: Settings;
  /** Given only to someone who may say who made the sale. */
  sellers?: { id: string; name: string }[];
  onHand: Record<string, number>;
  locale: string;
  /** An order already sent to the supplier stays sent when it is corrected. */
  orderStatus?: "draft" | "ordered";
}

let seq = 0;
function lineId(): string {
  return `l${Date.now().toString(36)}${seq++}`;
}

/** The column's name above its box, where a phone shows no table head. */
function PhoneLabel({ children }: { children: React.ReactNode }) {
  return (
    <span aria-hidden="true" className="md:hidden block mb-1 text-2xs text-muted">
      {children}
    </span>
  );
}

export function DocumentEditor({
  kind,
  docId,
  initial,
  parties,
  items,
  warehouses,
  settings,
  sellers,
  onHand,
  locale,
  orderStatus = "draft",
}: Props) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [doc, setDoc] = useState<EditorDoc>(initial);
  const [error, setError] = useState<string | null>(null);

  // A quote is written like an invoice: selling prices, to a customer.
  const isSales = kind !== "purchase";
  const isQuote = kind === "quote";
  const base = settings.baseCurrency;

  const totals = useMemo(
    () => computeTotals(doc.lines, doc.discountKind, doc.discountValue),
    [doc.lines, doc.discountKind, doc.discountValue],
  );

  const money = (n: number) => formatMoney(n, doc.currency, locale);
  const itemById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

  const home = isQuote
    ? { href: "/quotes", label: t("nav.quotes") }
    : isSales
      ? { href: "/invoices", label: t("nav.sales") }
      : { href: "/purchases", label: t("nav.purchasing") };

  // Closing the tab on a half-written document asks first.
  const saved = useRef(false);
  const dirty = doc !== initial;
  useEffect(() => {
    if (!dirty) return;
    const ask = (e: BeforeUnloadEvent) => {
      if (!saved.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);

  function patch(next: Partial<EditorDoc>) {
    setDoc((d) => ({ ...d, ...next }));
  }

  function patchLine(id: string, next: Partial<DocumentLine>) {
    setDoc((d) => ({
      ...d,
      lines: d.lines.map((l) => (l.id === id ? { ...l, ...next } : l)),
    }));
  }

  /** What an item puts on a line, in the document's currency. */
  function fromItem(itemId: string): Partial<DocumentLine> {
    const item = itemById.get(itemId);
    if (!item) return { itemId: null };
    const baseAmount = isSales ? item.price : item.cost;
    return {
      itemId,
      description: localName(item, locale),
      unitPrice: Math.round((baseAmount / (doc.fxRate || 1)) * 100) / 100,
      taxRate: isSales ? item.taxRate : 0,
    };
  }

  function addLine(itemId?: string) {
    const line: DocumentLine = {
      id: lineId(),
      itemId: null,
      description: "",
      qty: 1,
      unitPrice: 0,
      discountPercent: 0,
      taxRate: isSales ? settings.defaultTaxRate : 0,
      ...(itemId ? fromItem(itemId) : {}),
    };
    setDoc((d) => ({ ...d, lines: [...d.lines, line] }));
  }

  function removeLine(id: string) {
    setDoc((d) => ({ ...d, lines: d.lines.filter((l) => l.id !== id) }));
  }

  /**
   * Picking an item fills the line from the catalogue: the selling price on a
   * sale, the cost on a purchase. The quantity typed already stays.
   */
  function chooseItem(id: string, itemId: string) {
    patchLine(id, fromItem(itemId));
  }

  function changeCurrency(code: CurrencyCode) {
    const rate = rateFor(settings, code);
    // Re-express the existing line prices in the new currency so the document
    // keeps its value instead of silently changing what the customer owes.
    const factor = (doc.fxRate || 1) / (rate || 1);
    setDoc((d) => ({
      ...d,
      currency: code,
      fxRate: rate,
      lines: d.lines.map((l) => ({
        ...l,
        unitPrice: Math.round(l.unitPrice * factor * 100) / 100,
      })),
    }));
  }

  function save() {
    setError(null);
    startTransition(async () => {
      const common = {
        warehouseId: doc.warehouseId,
        date: doc.date,
        currency: doc.currency,
        fxRate: doc.fxRate,
        discountKind: doc.discountKind,
        discountValue: doc.discountValue,
        lines: doc.lines,
        notes: doc.notes,
      };

      const seller = sellers ? { sellerId: doc.sellerId } : {};

      const result = isQuote
        ? await saveQuote(docId, { ...common, customerId: doc.partyId, validUntil: doc.secondDate, ...seller })
        : isSales
        ? await saveInvoice(docId, {
            ...common,
            customerId: doc.partyId,
            dueDate: doc.secondDate,
            ...seller,
            status: "draft",
          })
        : await saveOrder(docId, {
            ...common,
            supplierId: doc.partyId,
            expectedDate: doc.secondDate,
            status: orderStatus,
          });

      if (result.ok) {
        saved.current = true;
        toast(t("msg.saved"));
        router.push(`${home.href}/${result.data}`);
      } else {
        setError(
          t(result.errorKey as MessageKey) + (result.detail ? ` — ${result.detail}` : ""),
        );
      }
    });
  }

  const title = t(isQuote ? "quote.new" : isSales ? "page.invoices.new" : "page.purchases.new");
  const partyLabel = isSales ? t("label.customer") : t("label.supplier");
  const secondDateLabel = t(isQuote ? "label.validUntil" : isSales ? "label.dueDate" : "label.expectedDate");

  const party = parties.find((p) => p.id === doc.partyId);
  const itemOptions = useMemo(
    () =>
      items.map((i) => ({
        value: i.id,
        label: `${localName(i, locale)} ${i.sku}`,
        plain: `${localName(i, locale)} · ${i.sku} (${formatNumber(onHand[i.id] ?? 0, locale)})`,
        node: (
          <span className="flex items-baseline gap-2 min-w-0">
            <bdi className="truncate">{localName(i, locale)}</bdi>
            <Num className="shrink-0 text-2xs text-faint">{i.sku}</Num>
          </span>
        ),
        hint: (
          <Num className={cn(isSales && !(onHand[i.id] > 0) && "text-danger")}>{formatNumber(onHand[i.id] ?? 0, locale)}</Num>
        ),
      })),
    [items, onHand, locale, isSales],
  );
  const currencies = [base, ...settings.currencies.map((c) => c.code).filter((c) => c !== base)];
  const others = totals.tax > 0 || totals.discount > 0;

  return (
    <>
      <PageHeader
        title={docId ? t("action.edit") : title}
        back={home}
        actions={
          <>
            <Button variant="ghost" onClick={() => router.back()} disabled={pending}>
              {t("action.cancel")}
            </Button>
            <Button variant="primary" onClick={save} disabled={pending}>
              {t(kind === "purchase" ? "action.save" : isQuote ? "quote.saveIt" : "invoice.saveDraft")}
            </Button>
          </>
        }
      />

      {/* One sheet, read from the top down like the paper it becomes. */}
      <div className="max-w-6xl">
        {error && (
          <p role="alert" className="text-xs text-danger bg-danger-soft rounded-sm px-4 py-3 mb-4">
            {error}
          </p>
        )}

        <div className="pb-4 hairline-b">
          <Picker
            label={partyLabel}
            value={doc.partyId}
            onChange={(partyId) => patch({ partyId })}
            search
            options={parties.map((p) => ({ value: p.id, label: p.name }))}
            className="group flex items-center gap-3 w-full md:w-auto md:min-w-96 text-start rounded-sm border border-line-strong hover:bg-sunken px-3 py-1.5 transition-colors"
          >
            <span className="flex-1 min-w-0">
              <span className="block text-2xs text-muted">{partyLabel}</span>
              <span className={cn("block text-base truncate", party ? "font-semibold" : "text-faint")}>
                <bdi>{party?.name ?? t(isSales ? "doc.chooseCustomer" : "doc.chooseSupplier")}</bdi>
              </span>
            </span>
            <IconChevronDown size={16} className="shrink-0 text-muted" />
          </Picker>
          {parties.length === 0 && (
            <p className="text-2xs text-warn mt-2">
              {t(isSales ? "setup.noCustomers" : "setup.noSuppliers")}{" "}
              <Link
                href={isSales ? "/customers" : "/suppliers"}
                className="font-semibold text-accent underline underline-offset-2"
              >
                {t("setup.addOne")}
              </Link>
            </p>
          )}

          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,8.25rem),1fr))] md:flex md:flex-wrap gap-3 mt-3 md:[&>*]:w-44">
            <Field label={t("label.date")}>
              <DateInput value={doc.date} onChange={(v) => patch({ date: v })} />
            </Field>
            <Field label={secondDateLabel}>
              <DateInput value={doc.secondDate} onChange={(v) => patch({ secondDate: v })} />
            </Field>
            {/* With one warehouse there is nothing to choose. */}
            {(warehouses.length > 1 || !doc.warehouseId) && (
              <Field label={t("label.warehouse")}>
                <Select value={doc.warehouseId} onChange={(e) => patch({ warehouseId: e.target.value })}>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {localName(w, locale)}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {sellers && (
              <Field label={t("label.seller")}>
                <Select value={doc.sellerId ?? ""} onChange={(e) => patch({ sellerId: e.target.value || null })}>
                  <option value="">{t("label.none")}</option>
                  {sellers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {currencies.length > 1 && (
              <Field label={t("label.currency")}>
                <Select value={doc.currency} onChange={(e) => changeCurrency(e.target.value as CurrencyCode)}>
                  {currencies.map((c) => (
                    <option key={c} value={c}>
                      {t(`cur.${c}`)}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
            {doc.currency !== base && (
              <RateField code={doc.currency} base={base} rate={doc.fxRate} onChange={(fxRate) => patch({ fxRate })} />
            )}
          </div>
        </div>

        {doc.lines.length > 0 && (
          <div className="overflow-x-auto mt-2">
            {/* On a phone each line is a small form of its own: six columns leave a box too narrow to read. */}
            <table className="w-full text-xs max-md:block">
              <thead className="max-md:hidden">
                <tr className="hairline-b text-2xs text-muted">
                  <th className="h-10 pe-2 text-start font-medium min-w-44">{t("label.item")}</th>
                  <th className="h-10 px-2 text-start font-medium w-24">{t("label.qty")}</th>
                  <th className="h-10 px-2 text-start font-medium w-32 min-w-28">{t("label.unitPrice")}</th>
                  <th className="h-10 px-2 text-start font-medium w-24">{t("label.discount")} %</th>
                  <th className="h-10 px-2 text-start font-medium w-24">{t("label.tax")} %</th>
                  <th className="h-10 px-2 text-end font-medium w-36">{t("label.lineTotal")}</th>
                  <th className="w-10" />
                </tr>
              </thead>
              <tbody className="max-md:block">
                {doc.lines.map((line, index) => {
                  const lineTotal = totals.lines[index];
                  const item = line.itemId ? itemById.get(line.itemId) : undefined;
                  const available = line.itemId ? (onHand[line.itemId] ?? 0) : null;
                  const short = isSales && available !== null && line.qty > available;
                  const number = (key: "qty" | "unitPrice" | "discountPercent" | "taxRate", label: string, max?: number) => (
                    <td className="px-2 py-1.5 max-md:px-0">
                      <PhoneLabel>{label}</PhoneLabel>
                      <NumberInput
                        aria-label={label}
                        value={line[key]}
                        min={0}
                        max={max}
                        step="any"
                        onFocus={(e) => e.target.select()}
                        onChange={(e) => patchLine(line.id, { [key]: Number(e.target.value) })}
                      />
                    </td>
                  );

                  return (
                    <tr
                      key={line.id}
                      className="hairline-b align-top max-md:grid max-md:grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] max-md:gap-x-3 max-md:py-2"
                    >
                      <td className="pe-2 py-1.5 max-md:col-span-full max-md:pe-0">
                        <Input
                          aria-label={t("label.description")}
                          value={line.description}
                          autoFocus={!item && !line.description && index === doc.lines.length - 1}
                          onChange={(e) => patchLine(line.id, { description: e.target.value })}
                          placeholder={t("doc.freeLineHint")}
                          className={cn(item && "border-transparent! bg-transparent! ps-0! font-semibold hover:border-line!")}
                        />
                        {item && (
                          <Picker
                            label={t("label.item")}
                            value={line.itemId}
                            onChange={(id) => chooseItem(line.id, id)}
                            options={itemOptions}
                            search
                            className="flex items-center gap-2 h-6 max-w-full text-2xs text-muted hover:text-ink"
                          >
                            <Num>{item.sku}</Num>
                            <IconChevronDown size={14} className="shrink-0" />
                          </Picker>
                        )}
                        {short && (
                          <p className="text-2xs text-danger mt-1">
                            {t("msg.insufficientStock")}: <Num>{formatNumber(available ?? 0, locale)}</Num>
                          </p>
                        )}
                      </td>
                      {number("qty", t("label.qty"))}
                      {number("unitPrice", t("label.unitPrice"))}
                      {number("discountPercent", `${t("label.discount")} %`, 100)}
                      {number("taxRate", `${t("label.tax")} %`, 100)}
                      <td className="px-2 py-1.5 text-end max-md:text-start max-md:px-0">
                        <PhoneLabel>{t("label.lineTotal")}</PhoneLabel>
                        <Num className="font-semibold leading-9 inline-block">{money(lineTotal?.total ?? 0)}</Num>
                      </td>
                      <td className="py-1.5 max-md:text-end max-md:self-end">
                        <button
                          type="button"
                          className="hit inline-grid place-items-center size-9 rounded-sm text-faint hover:text-danger hover:bg-sunken transition-colors"
                          onClick={() => removeLine(line.id)}
                          aria-label={t("action.removeLine")}
                        >
                          <IconClose size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 mt-3">
          <Picker
            label={t("doc.addItem")}
            options={itemOptions}
            onChange={(id) => addLine(id)}
            search
            className="inline-flex items-center gap-2 hit h-9 px-3.5 rounded-btn border border-line-strong/70 bg-surface text-xs font-semibold hover:bg-sunken"
          >
            <IconPlus size={16} />
            {t("doc.addItem")}
          </Picker>
          <Button variant="ghost" onClick={() => addLine()}>
            {t("doc.addFree")}
          </Button>
        </div>

        {/* On a phone the total comes straight after the lines, and the notes last. */}
        <div className="grid grid-cols-[minmax(0,1fr)] md:grid-cols-[minmax(0,1fr)_20rem] gap-x-12 gap-y-5 mt-6 items-start">
          <Field label={t("doc.notes")} className="max-md:order-last">
            <Textarea value={doc.notes} onChange={(e) => patch({ notes: e.target.value })} rows={3} />
          </Field>

          <dl className="flex flex-col gap-2 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-x-3">
              <dt className="text-muted">{t("label.subtotal")}</dt>
              <dd>
                <Num>{money(totals.subtotal)}</Num>
              </dd>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <dt className="text-muted">{t("label.discount")}</dt>
              <dd className="flex flex-wrap gap-2">
                <NumberInput
                  aria-label={t("label.discount")}
                  value={doc.discountValue}
                  min={0}
                  step="any"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => patch({ discountValue: Number(e.target.value) })}
                  className="w-20"
                />
                <Select
                  aria-label={t("label.discount")}
                  value={doc.discountKind}
                  onChange={(e) => patch({ discountKind: e.target.value as DiscountKind })}
                  className="w-24"
                >
                  <option value="percent">%</option>
                  <option value="amount">{t(`cur.${doc.currency}`)}</option>
                </Select>
              </dd>
            </div>
            {others && (
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <dt className="text-muted">{t("label.net")}</dt>
                <dd>
                  <Num>{money(totals.net)}</Num>
                </dd>
              </div>
            )}
            {totals.tax > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-x-3">
                <dt className="text-muted">{t("label.tax")}</dt>
                <dd>
                  <Num>{money(totals.tax)}</Num>
                </dd>
              </div>
            )}
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 pt-3 hairline-t" aria-live="polite">
              <dt className="text-sm font-semibold">{t("label.total")}</dt>
              <dd className="text-end">
                <Num className="text-2xl font-semibold leading-tight">{money(totals.total)}</Num>
                {doc.currency !== base && (
                  <span className="block text-2xs text-muted mt-1">
                    <Num>{formatMoney(toBase(totals.total, doc.fxRate), base, locale)}</Num>
                  </span>
                )}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </>
  );
}
