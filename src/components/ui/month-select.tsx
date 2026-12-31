"use client";

import { useMemo } from "react";
import { useLocale } from "@/lib/i18n/context";
import { formatMonth, startOfMonth } from "@/lib/dates";
import { Select } from "./primitives";

/** The month a list opens on: the last one with anything in it. */
export function lastMonth(dates: string[]): string {
  return dates.length ? startOfMonth(dates.reduce((a, b) => (a > b ? a : b))) : "";
}

export const inMonth = (date: string, month: string) => !month || date.slice(0, 7) === month.slice(0, 7);

/** The books are kept by the month, so a money list is read by the month. */
export function MonthSelect({ dates, value, onChange }: { dates: string[]; value: string; onChange: (m: string) => void }) {
  const { t, locale } = useLocale();
  const months = useMemo(
    () => [...new Set([...dates.map((d) => startOfMonth(d)), ...(value ? [value] : [])])].sort().reverse(),
    [dates, value],
  );
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} aria-label={t("label.month")} className="w-auto min-w-0 md:min-w-40">
      <option value="">{t("label.allMonths")}</option>
      {months.map((m) => (
        <option key={m} value={m}>
          {formatMonth(m, locale)}
        </option>
      ))}
    </Select>
  );
}
