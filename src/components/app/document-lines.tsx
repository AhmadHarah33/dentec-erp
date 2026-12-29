"use client";

import { useMemo, type ReactNode } from "react";
import type { CurrencyCode, DiscountKind, DocumentLine } from "@/lib/data/types";
import { useLocale } from "@/lib/i18n/context";
import { computeTotals, formatMoney, formatNumber, toBase } from "@/lib/money";
import { Num } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";

export interface LineName {
  name: string;
  sku: string;
}

/**
 * What an invoice, a quote or a purchase order holds, and what it adds up to.
 * A table where there is room and on paper, a list on a phone. The discount
 * and tax columns appear only on a document that has any.
 */
export function DocumentLines({
  doc,
  names,
  base,
  received = false,
  children,
}: {
  doc: {
    lines: DocumentLine[];
    currency: CurrencyCode;
    fxRate: number;
    discountKind: DiscountKind;
    discountValue: number;
    notes: string;
  };
  /** In line order. */
  names: LineName[];
  base: CurrencyCode;
  /** Show how much of each line has arrived. */
  received?: boolean;
  /** Further rows under the total, such as what was paid. */
  children?: ReactNode;
}) {
  const { t, locale } = useLocale();
  const totals = useMemo(() => computeTotals(doc.lines, doc.discountKind, doc.discountValue), [doc]);
  const money = (n: number) => formatMoney(n, doc.currency, locale);
  const discounted = doc.lines.some((l) => l.discountPercent > 0);
  const taxed = totals.tax > 0;
  const head = "h-10 px-3 font-medium text-end";
  const cell = "h-12 px-3 text-end";
  const nameOf = (i: number) => names[i]?.name || doc.lines[i].description || "—";

  return (
    <>
      <table className="w-full text-xs max-sm:hidden print:table">
        <thead>
          <tr className="hairline-b text-2xs text-muted">
            <th className="h-10 px-4 font-medium text-start">{t("label.item")}</th>
            <th className={cn(head, "w-20")}>{t("label.qty")}</th>
            {received && <th className={cn(head, "w-20")}>{t("purchase.receivedSoFar")}</th>}
            <th className={cn(head, "w-32")}>{t("label.unitPrice")}</th>
            {discounted && <th className={cn(head, "w-20")}>{t("label.discount")}</th>}
            {taxed && <th className={cn(head, "w-20")}>{t("label.tax")}</th>}
            <th className={cn(head, "w-36 pe-4")}>{t("label.lineTotal")}</th>
          </tr>
        </thead>
        <tbody>
          {doc.lines.map((line, i) => (
            <tr key={line.id} className="hairline-b">
              <td className="h-12 px-4 py-2">
                <span className="font-medium">
                  <bdi>{nameOf(i)}</bdi>
                </span>
                {names[i]?.sku && (
                  <span className="ms-2">
                    <Num className="text-2xs text-faint">{names[i].sku}</Num>
                  </span>
                )}
              </td>
              <td className={cell}>
                <Num>{formatNumber(line.qty, locale)}</Num>
              </td>
              {received && (
                <td className={cell}>
                  <Num className={(line.receivedQty ?? 0) < line.qty ? "text-warn font-semibold" : "text-muted"}>
                    {formatNumber(line.receivedQty ?? 0, locale)}
                  </Num>
                </td>
              )}
              <td className={cell}>
                <Num>{money(line.unitPrice)}</Num>
              </td>
              {discounted && (
                <td className={cn(cell, "text-muted")}>
                  <Num>{line.discountPercent ? `${line.discountPercent}%` : "—"}</Num>
                </td>
              )}
              {taxed && (
                <td className={cn(cell, "text-muted")}>
                  <Num>{line.taxRate ? `${line.taxRate}%` : "—"}</Num>
                </td>
              )}
              <td className={cn(cell, "pe-4")}>
                <Num className="font-semibold">{money(totals.lines[i]?.total ?? 0)}</Num>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ul className="px-4 sm:hidden print:hidden">
        {doc.lines.map((line, i) => (
          <li key={line.id} className="flex items-start gap-4 py-3 hairline-b text-xs">
            <span className="flex-1 min-w-0">
              <span className="block font-medium">
                <bdi>{nameOf(i)}</bdi>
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
              {received && (
                <span className="block text-2xs text-muted">
                  {t("purchase.receivedSoFar")} <Num>{formatNumber(line.receivedQty ?? 0, locale)}</Num>
                </span>
              )}
              {names[i]?.sku && <Num className="text-2xs text-faint">{names[i].sku}</Num>}
            </span>
            <Num className="font-semibold">{money(totals.lines[i]?.total ?? 0)}</Num>
          </li>
        ))}
      </ul>

      {/* Under the lines, where paper puts it too. */}
      <dl className="ms-auto sm:w-80 print:w-72 px-4 py-4 text-xs grid gap-2">
        {(totals.discount > 0 || taxed) && (
          <TotalRow label={t("label.subtotal")}>{money(totals.subtotal)}</TotalRow>
        )}
        {totals.discount > 0 && <TotalRow label={t("label.discount")}>−{money(totals.discount)}</TotalRow>}
        {totals.discount > 0 && taxed && <TotalRow label={t("label.net")}>{money(totals.net)}</TotalRow>}
        {taxed && <TotalRow label={t("label.tax")}>{money(totals.tax)}</TotalRow>}
        <div className="flex items-baseline justify-between gap-4 pt-2 hairline-t font-semibold">
          <dt>{t("label.total")}</dt>
          <dd>
            <Num className="text-base">{money(totals.total)}</Num>
          </dd>
        </div>
        {doc.currency !== base && (
          <TotalRow label={t(`cur.${base}`)}>{formatMoney(toBase(totals.total, doc.fxRate), base, locale)}</TotalRow>
        )}
        {children}
      </dl>

      {doc.notes && (
        <p className="px-4 pb-4 text-2xs text-muted whitespace-pre-line">
          <bdi>{doc.notes}</bdi>
        </p>
      )}
    </>
  );
}

export function TotalRow({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted">{label}</dt>
      <dd>
        <Num className={className}>{children}</Num>
      </dd>
    </div>
  );
}
