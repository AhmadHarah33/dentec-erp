"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CurrencyCode } from "@/lib/data/types";
import type { ProfitRow } from "@/lib/reports";
import type { MessageKey } from "@/lib/i18n";
import { useLocale } from "@/lib/i18n/context";
import { formatMonth, formatMonthName, today } from "@/lib/dates";
import { saveExcel } from "@/lib/excel";
import { formatMoneyWhole, formatNumber } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Figures } from "@/components/app/figures";
import { IconPrint, IconSheet } from "@/components/ui/icons";
import { Num, Select } from "@/components/ui/primitives";
import { IconButton } from "@/components/ui/list-toolbar";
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
  // Below a full desktop there is no room for twelve columns: it reads the whole year or one month.
  const [month, setMonth] = useState("");
  const whole = (n: number) => formatMoneyWhole(n, currency, locale);
  const cell = (n: number) => (Math.abs(n) < 0.5 ? "—" : formatNumber(Math.round(n), locale, 0));
  const name = (key: ProfitRow["key"]) => t(NAMES[key] ?? (`expense.${key}` as MessageKey));
  const total = (key: ProfitRow["key"]) => rows.find((r) => r.key === key)?.total ?? 0;
  // A year still running ends with this month, not with empty columns.
  const now = today();
  const count = String(year) === now.slice(0, 4) ? Number(now.slice(5, 7)) : 12;
  const months = Array.from({ length: count }, (_, i) => `${year}-${String(i + 1).padStart(2, "0")}-01`);

  // The month picked in a full year may not have come yet in this one.
  const shownMonth = Number(month) < count ? month : "";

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
          className="w-24 md:w-32"
        >
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </Select>
        <Select
          value={shownMonth}
          onChange={(e) => setMonth(e.target.value)}
          aria-label={t("label.month")}
          className="w-32 xl:hidden"
        >
          <option value="">{t("report.wholeYear")}</option>
          {months.map((m, i) => (
            <option key={m} value={i}>
              {formatMonthName(m, locale)}
            </option>
          ))}
        </Select>
        <div className="flex items-center ms-auto xl:ms-0">
          <IconButton label={t("action.excel")} onClick={excel}>
            <IconSheet size={18} />
          </IconButton>
          <IconButton label={t("action.print")} onClick={() => window.print()}>
            <IconPrint size={18} />
          </IconButton>
        </div>
      </div>

      <dl className="xl:hidden print:hidden text-xs max-w-xl">
        {rows.map((r) => {
          const value = shownMonth === "" ? r.total : r.months[Number(shownMonth)];
          const net = r.key === "net";
          return (
            <div
              key={r.key}
              className={cn(
                "flex items-center justify-between gap-3 min-h-10 hairline-b",
                RESULT.has(r.key) && "font-semibold",
                net && "bg-sunken -mx-2 px-2 rounded-sm",
              )}
            >
              <dt>{name(r.key)}</dt>
              <dd className={cn("min-w-14 text-end rtl:text-start", (net || r.key === "gross") && value < -0.5 && "text-danger")}>
                <Num>{cell(value)}</Num>
              </dd>
            </div>
          );
        })}
      </dl>
      <div className="max-xl:hidden print:block overflow-x-auto print:overflow-visible" tabIndex={0} role="region" aria-label={t("report.profit")}>
        <table className="w-full text-2xs min-[1400px]:text-xs">
          <thead>
            <tr className="hairline-b text-2xs text-muted">
              <th className="sticky start-0 bg-surface h-9 ps-2 pe-4 text-start font-medium min-w-36">{t("report.pl.line")}</th>
              {months.map((m) => (
                <th key={m} className="w-[6%] h-9 px-1.5 text-end rtl:text-start font-medium whitespace-nowrap">
                  {formatMonthName(m, locale)}
                </th>
              ))}
              <th className="sticky end-0 bg-surface h-9 ps-3 pe-2 text-end rtl:text-start font-semibold text-ink">{t("label.total")}</th>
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
                      "sticky start-0 h-10 ps-2 pe-4 text-start whitespace-nowrap",
                      net ? "bg-sunken" : "bg-surface",
                      result ? "font-semibold" : "font-normal",
                    )}
                  >
                    {name(r.key)}
                  </th>
                  {r.months.slice(0, count).map((v, i) => (
                    <td key={i} className={cn("h-10 px-1.5 text-end rtl:text-start", (net || r.key === "gross") && v < -0.5 && "text-danger")}>
                      <Num>{cell(v)}</Num>
                    </td>
                  ))}
                  <td className={cn("sticky end-0 h-10 ps-3 pe-2 text-end rtl:text-start font-semibold", net ? "bg-sunken" : "bg-surface", net && (r.total < 0 ? "text-danger" : "text-success"))}>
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
