"use client";

import { useRouter } from "next/navigation";
import type { CurrencyCode } from "@/lib/data/types";
import type { ProfitRow } from "@/lib/reports";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/i18n/context";
import { formatMonth, today } from "@/lib/dates";
import { saveExcel } from "@/lib/excel";
import { formatMoneyWhole, formatNumber } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Figures } from "@/components/app/figures";
import { IconPrint, IconSheet } from "@/components/ui/icons";
import { Button, Num, Select } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

const NAMES: Partial<Record<ProfitRow["key"], MessageKey>> = {
  sales: "report.pl.sales",
  goods: "report.pl.goods",
  gross: "report.pl.gross",
  expenses: "report.pl.expenses",
  net: "report.pl.net",
};
const RESULT = new Set<ProfitRow["key"]>(["gross", "expenses", "net"]);

/** A year of profit and loss: read down a month, or along a line. */
export function ProfitClient({
  rows,
  year,
  years,
  currency,
}: {
  rows: ProfitRow[];
  year: number;
  years: number[];
  currency: CurrencyCode;
}) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const toast = useToast();
  const whole = (n: number) => formatMoneyWhole(n, currency, locale);
  const cell = (n: number) => (Math.abs(n) < 0.5 ? "—" : formatNumber(Math.round(n), locale, 0));
  const name = (key: ProfitRow["key"]) => t(NAMES[key] ?? (`expense.${key}` as MessageKey));
  const total = (key: ProfitRow["key"]) => rows.find((r) => r.key === key)?.total ?? 0;
  // A year still running ends with this month, not with empty columns.
  const now = today();
  const count = String(year) === now.slice(0, 4) ? Number(now.slice(5, 7)) : 12;
  const months = Array.from({ length: count }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}-01`);

  const excel = () =>
    saveExcel(
      `${t("report.profit")}-${year}`,
      [
        { header: t("report.pl.line"), value: (r: ProfitRow) => name(r.key) },
        ...months.map((m, i) => ({ header: formatMonth(m, locale), value: (r: ProfitRow) => r.months[i] })),
        { header: `${t("label.total")} (${currency})`, value: (r: ProfitRow) => r.total },
      ],
      rows,
      locale === "ar",
    ).catch(() => toast(t("msg.error"), "danger"));

  return (
    <div className="print-wide">
      <Figures
        items={[
          { label: t("report.pl.sales"), value: whole(total("sales")) },
          { label: t("report.pl.gross"), value: whole(total("gross")) },
          { label: t("report.pl.expenses"), value: whole(total("expenses")) },
          { label: t("report.pl.net"), value: whole(total("net")), tone: total("net") < 0 ? "bad" : "good" },
        ]}
      />
      <div className="flex flex-wrap items-center gap-2 mb-3 no-print">
        <Select
          value={String(year)}
          onChange={(e) => router.replace(`/reports?year=${e.target.value}`, { scroll: false })}
          aria-label={t("report.year")}
          className="w-32"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </Select>
        <Button onClick={excel}>
          <IconSheet size={18} />
          {t("action.excel")}
        </Button>
        <Button onClick={() => window.print()}>
          <IconPrint size={18} />
          {t("action.print")}
        </Button>
      </div>

      <div className="overflow-x-auto print:overflow-visible" tabIndex={0} role="region" aria-label={t("report.profit")}>
        <table className="w-full text-xs">
          <thead>
            <tr className="hairline-b text-2xs text-muted">
              <th className="sticky start-0 bg-surface h-10 pe-4 text-start font-medium min-w-40">{t("report.pl.line")}</th>
              {months.map((m) => (
                <th key={m} className="h-10 px-2 text-end font-medium whitespace-nowrap">
                  {formatMonth(m, locale)}
                </th>
              ))}
              <th className="h-10 ps-4 text-end font-semibold text-ink">{t("label.total")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const result = RESULT.has(r.key);
              const net = r.key === "net";
              return (
                <tr key={r.key} className={cn("hairline-b", result && "font-semibold", net && "bg-sunken")}>
                  <th
                    scope="row"
                    className={cn(
                      "sticky start-0 h-11 pe-4 text-start whitespace-nowrap",
                      net ? "bg-sunken ps-2" : "bg-surface",
                      result ? "font-semibold" : "font-normal",
                    )}
                  >
                    {name(r.key)}
                  </th>
                  {r.months.slice(0, count).map((v, i) => (
                    <td key={i} className={cn("h-11 px-2 text-end", (net || r.key === "gross") && v < -0.5 && "text-danger")}>
                      <Num>{cell(v)}</Num>
                    </td>
                  ))}
                  <td className={cn("h-11 ps-4 pe-2 text-end font-semibold", net && (r.total < 0 ? "text-danger" : "text-success"))}>
                    <Num>{cell(r.total)}</Num>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="text-2xs text-muted mt-4 max-w-prose">{t("report.pl.note", { c: t(`cur.${currency}`) })}</p>
    </div>
  );
}
