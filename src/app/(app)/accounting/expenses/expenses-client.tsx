"use client";

import { useMemo, useState } from "react";
import type { Expense } from "@/lib/data/types";
import type { MoneyForms } from "@/lib/money-forms";
import { useLocale } from "@/lib/i18n/context";
import { formatDate, formatDateShort } from "@/lib/dates";
import { EXPENSE_CATEGORIES } from "@/lib/labels";
import { formatMoney, formatMoneyWhole, round2 } from "@/lib/money";
import { expenseBase } from "@/lib/queries";
import { useOpenFromUrl } from "@/lib/use-open-from-url";
import { useCan } from "@/components/app/member-context";
import { useMoneyWindows } from "@/components/app/money-windows";
import { cn } from "@/lib/cn";
import { IconPlus } from "@/components/ui/icons";
import { inMonth, lastMonth, MonthSelect } from "@/components/ui/month-select";
import { Button, Num, Segmented, Select } from "@/components/ui/primitives";
import { DataTable, type Column } from "@/components/ui/table";
import { AccountingHeader } from "../header";

interface Row {
  expense: Expense;
  /** Empty: the company itself. */
  who: string;
}

/** Lines of a split a phone shows before "show all". */
const SHOWN = 4;

/** A share of the month, and a button that narrows the list to it. */
function Shares({
  title,
  rows,
  total,
  picked,
  onPick,
  money,
  className,
}: {
  title: string;
  rows: { key: string; label: string; value: number }[];
  total: number;
  picked: string;
  onPick: (key: string) => void;
  money: (n: number) => string;
  className?: string;
}) {
  const { t } = useLocale();
  const [all, setAll] = useState(false);
  const folds = rows.length > SHOWN + 1 && !all;
  return (
    <section className={className}>
      <h2 className="text-xs font-semibold mb-1 max-md:sr-only">{title}</h2>
      <ul className="-mx-2">
        {rows.map((r, i) => (
          <li key={r.key} className={cn(folds && i >= SHOWN && picked !== r.key && "max-md:hidden")}>
            <button
              type="button"
              aria-pressed={picked === r.key}
              onClick={() => onPick(picked === r.key ? "" : r.key)}
              className={cn(
                "relative w-full flex items-center justify-between gap-4 min-h-11 md:min-h-8 px-2 rounded-sm text-xs transition-colors",
                picked === r.key ? "bg-accent-soft font-semibold" : "hover:bg-sunken",
              )}
            >
              <bdi className="truncate">{r.label}</bdi>
              <span className="flex items-center gap-3 shrink-0">
                <span aria-hidden="true" className="w-24 h-1.5 rounded-full bg-sunken overflow-hidden max-sm:hidden">
                  <span
                    className="block h-full rounded-full bg-accent"
                    style={{ width: `${total > 0 ? Math.max((r.value / total) * 100, 2) : 0}%` }}
                  />
                </span>
                <Num className="md:min-w-16 text-end">{money(r.value)}</Num>
              </span>
            </button>
          </li>
        ))}
      </ul>
      {folds && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="hit md:hidden h-9 text-2xs font-medium text-muted hover:text-ink"
        >
          {t("list.showAll")} (<Num>{rows.length}</Num>)
        </button>
      )}
    </section>
  );
}

export function ExpensesClient({ rows, forms }: { rows: Row[]; forms: MoneyForms }) {
  const { t, locale } = useLocale();
  const canEdit = useCan("finance", "edit");
  const { openExpense, windows } = useMoneyWindows(forms);
  const dates = useMemo(() => rows.map((r) => r.expense.date), [rows]);
  const [month, setMonth] = useState(() => lastMonth(dates));
  const [category, setCategory] = useState("");
  const [person, setPerson] = useState("");
  // A phone shows one of the two splits at a time.
  const [split, setSplit] = useState<"what" | "who">("what");
  useOpenFromUrl("expense", () => canEdit && openExpense(null));

  const whole = (n: number) => formatMoneyWhole(n, forms.base, locale);
  const ofMonth = useMemo(() => rows.filter((r) => inMonth(r.expense.date, month)), [rows, month]);
  const who = (r: Row) => r.expense.spentById ?? "company";
  const whoName = (r: Row) => r.who || t("expense.company");
  const total = round2(ofMonth.reduce((s, r) => s + expenseBase(r.expense), 0));
  const shares = (key: (r: Row) => string, label: (r: Row) => string) => {
    const map = new Map<string, { key: string; label: string; value: number }>();
    for (const r of ofMonth) {
      const row = map.get(key(r)) ?? { key: key(r), label: label(r), value: 0 };
      row.value += expenseBase(r.expense);
      map.set(key(r), row);
    }
    return [...map.values()].sort((a, b) => b.value - a.value);
  };

  const shown = ofMonth.filter((r) => (!category || r.expense.category === category) && (!person || who(r) === person));

  const columns: Column<Row>[] = [
    {
      key: "description",
      header: t("label.description"),
      sort: (r) => r.expense.description,
      search: (r) => `${r.expense.description} ${r.who}`,
      render: (r) => <bdi>{r.expense.description}</bdi>,
      excel: (r) => r.expense.description,
    },
    {
      key: "category",
      header: t("expense.kind"),
      width: "160px",
      phone: "meta",
      sort: (r) => r.expense.category,
      render: (r) => <span className="text-2xs text-muted">{t(`expense.${r.expense.category}`)}</span>,
      excel: (r) => t(`expense.${r.expense.category}`),
    },
    {
      key: "who",
      header: t("expense.who"),
      width: "150px",
      sort: whoName,
      render: (r) => <span className={cn("text-2xs", !r.who && "text-muted")}><bdi>{whoName(r)}</bdi></span>,
      excel: whoName,
    },
    {
      key: "date",
      header: t("label.date"),
      width: "120px",
      phone: "meta",
      sort: (r) => r.expense.date,
      render: (r) => <Num className="text-2xs text-muted">{formatDate(r.expense.date, locale)}</Num>,
      phoneRender: (r) => <Num>{formatDateShort(r.expense.date, locale)}</Num>,
      excel: (r) => r.expense.date,
    },
    {
      key: "method",
      header: t("label.method"),
      width: "110px",
      tertiary: true,
      sort: (r) => r.expense.method,
      render: (r) => <span className="text-2xs text-muted">{t(`method.${r.expense.method}`)}</span>,
      excel: (r) => t(`method.${r.expense.method}`),
    },
    {
      key: "currency",
      header: t("label.currency"),
      excelOnly: true,
      render: () => null,
      excel: (r) => r.expense.currency,
    },
    {
      key: "amount",
      header: t("label.amount"),
      width: "150px",
      align: "end",
      phone: "value",
      sort: (r) => expenseBase(r.expense),
      render: (r) => <Num className="font-semibold">{formatMoney(r.expense.amount, r.expense.currency, locale)}</Num>,
      excel: (r) => r.expense.amount,
    },
    {
      key: "base",
      header: t("money.worth", { c: t(`cur.${forms.base}`) }),
      width: "150px",
      align: "end",
      tertiary: true,
      sort: (r) => expenseBase(r.expense),
      // Said only where it differs from the amount beside it.
      render: (r) =>
        r.expense.currency !== forms.base && (
          <Num className="text-muted">{formatMoney(expenseBase(r.expense), forms.base, locale)}</Num>
        ),
      excel: (r) => expenseBase(r.expense),
    },
  ];

  const add = canEdit && (
    <Button variant="primary" onClick={() => openExpense(null)}>
      <IconPlus size={16} />
      {t("page.accounting.newExpense")}
    </Button>
  );

  return (
    <>
      <AccountingHeader title="page.accounting.expenses" subtitle="expense.subtitle" />

      {/* The month rules the totals as well as the list, so it stands above both. */}
      <div className="w-fit mb-3 no-print">
        <MonthSelect dates={dates} value={month} onChange={setMonth} />
      </div>
      {ofMonth.length > 0 && (
        <div className="grid lg:grid-cols-[12rem_minmax(0,1fr)_minmax(0,1fr)] gap-x-10 gap-y-3 md:gap-y-5 mb-5">
          <dl className="max-md:flex max-md:items-baseline max-md:justify-between">
            <dt className="text-xs md:text-2xs text-muted">{t("page.accounting.expensesTotal")}</dt>
            <dd className="text-base md:text-2xl font-semibold md:font-medium leading-tight md:mt-1">
              <Num>{whole(total)}</Num>
            </dd>
          </dl>
          <div className="md:hidden">
            <Segmented
              ariaLabel={t("page.accounting.expensesTotal")}
              value={split}
              onChange={setSplit}
              options={[
                { value: "what", label: t("expense.what") },
                { value: "who", label: t("expense.who") },
              ]}
            />
          </div>
          <Shares
            className={cn(split !== "what" && "max-md:hidden")}
            title={t("expense.what")}
            rows={shares((r) => r.expense.category, (r) => t(`expense.${r.expense.category}`))}
            total={total}
            picked={category}
            onPick={setCategory}
            money={whole}
          />
          <Shares
            className={cn(split !== "who" && "max-md:hidden")}
            title={t("expense.who")}
            rows={shares(who, whoName)}
            total={total}
            picked={person}
            onPick={setPerson}
            money={whole}
          />
        </div>
      )}

      <DataTable
        rows={shown}
        columns={columns}
        rowKey={(r) => r.expense.id}
        onRowClick={canEdit ? (r) => openExpense(r.expense) : undefined}
        pageSize={30}
        action={add}
        exportName={t("page.accounting.expenses")}
        filtersActive={Boolean(category || person)}
        filters={
          <Select value={category} onChange={(e) => setCategory(e.target.value)} aria-label={t("expense.kind")} className="w-48">
            <option value="">{t("expense.anyKind")}</option>
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`expense.${c}`)}
              </option>
            ))}
          </Select>
        }
        emptyTitle={t("empty.expenses")}
        emptyAction={add}
      />
      {windows}
    </>
  );
}
