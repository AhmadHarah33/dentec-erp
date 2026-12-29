"use client";

import { useMemo, useState } from "react";
import type { CurrencyCode, Expense, Payment } from "@/lib/data/types";
import type { CashBalance, CashLine, CashLineKind } from "@/lib/cash";
import type { MoneyForms } from "@/lib/money-forms";
import { countCash, deleteCashEntry, exchangeCash, moveCash } from "@/app/actions/cash";
import { useLocale } from "@/lib/i18n/context";
import { formatDate, today } from "@/lib/dates";
import { formatMoney, round2 } from "@/lib/money";
import { cn } from "@/lib/cn";
import { useCan } from "@/components/app/member-context";
import { AmountRow, FormError, useMoneyWindows, useSave } from "@/components/app/money-windows";
import { Choice } from "@/components/ui/choice";
import { DateInput } from "@/components/ui/date-input";
import { Drawer, DrawerSection } from "@/components/ui/drawer";
import { IconCash, IconCount, IconExchange, IconMoneyIn } from "@/components/ui/icons";
import { inMonth, MonthSelect } from "@/components/ui/month-select";
import { DetailRow } from "@/components/ui/page";
import { Badge, Button, Field, Input, Num, type Tone } from "@/components/ui/primitives";
import { RecordWindow } from "@/components/ui/record-window";
import { DataTable, type Column } from "@/components/ui/table";
import { AccountingHeader } from "./header";

const KIND_TONE: Record<CashLineKind, Tone> = {
  payment: "success",
  expense: "danger",
  count: "warn",
  in: "accent",
  out: "accent",
  exchange: "neutral",
};

type Job = "count" | "move" | "exchange";

/** The cash box: what should be in it, and every movement that made it so. */
export function CashClient({
  balances,
  lines,
  payments,
  expenses,
  forms,
}: {
  balances: CashBalance[];
  lines: CashLine[];
  payments: Payment[];
  expenses: Expense[];
  forms: MoneyForms;
}) {
  const { t, locale } = useLocale();
  const canEdit = useCan("finance", "edit");
  const { openPayment, openExpense, windows } = useMoneyWindows(forms);
  const [job, setJob] = useState<Job | null>(null);
  const [entry, setEntry] = useState<CashLine | null>(null);
  const [currency, setCurrency] = useState<CurrencyCode>(balances[0].currency);
  const mine = useMemo(() => lines.filter((l) => l.currency === currency), [lines, currency]);
  const [month, setMonth] = useState("");
  // A currency nobody has used yet is in the windows, not on the page.
  const boxes = balances.filter((b, i) => i === 0 || lines.some((l) => l.currency === b.currency));
  const rows = useMemo(() => mine.filter((l) => inMonth(l.date, month)), [mine, month]);
  const money = (n: number, code: CurrencyCode = currency) => formatMoney(n, code, locale);

  const label = (l: CashLine) => l.label || t(`cash.k.${l.kind}`);

  function open(l: CashLine) {
    const payment = payments.find((p) => p.id === l.id);
    const expense = expenses.find((e) => e.id === l.id);
    if (canEdit && payment) openPayment(payment);
    else if (canEdit && expense) openExpense(expense);
    else setEntry(l);
  }

  const columns: Column<CashLine>[] = [
    {
      key: "label",
      header: t("label.description"),
      search: (l) => `${label(l)} ${l.who}`,
      render: (l) => <bdi>{label(l)}</bdi>,
      excel: label,
    },
    {
      key: "kind",
      header: t("label.type"),
      width: "130px",
      phone: "meta",
      render: (l) => <Badge tone={KIND_TONE[l.kind]}>{t(`cash.k.${l.kind}`)}</Badge>,
      excel: (l) => t(`cash.k.${l.kind}`),
    },
    {
      key: "date",
      header: t("label.date"),
      width: "120px",
      phone: "meta",
      render: (l) => <Num className="text-2xs text-muted">{formatDate(l.date, locale)}</Num>,
      excel: (l) => l.date,
    },
    {
      key: "who",
      header: t("cash.who"),
      width: "140px",
      tertiary: true,
      render: (l) => <span className="text-2xs text-muted"><bdi>{l.who || "—"}</bdi></span>,
      excel: (l) => l.who,
    },
    {
      key: "amount",
      header: t("cash.change"),
      width: "150px",
      align: "end",
      phone: "value",
      render: (l) => (
        <Num className={cn("font-semibold", l.amount > 0 ? "text-success" : l.amount < 0 ? "text-danger" : "text-faint")}>
          {l.amount > 0 ? "+" : ""}
          {money(l.amount)}
        </Num>
      ),
      excel: (l) => l.amount,
    },
    {
      key: "balance",
      header: t("cash.after"),
      width: "150px",
      align: "end",
      render: (l) => <Num className="text-muted">{money(l.balance)}</Num>,
      excel: (l) => l.balance,
    },
  ];

  return (
    <>
      <AccountingHeader title="cash.title" subtitle="cash.subtitle" />

      {/* One box per currency. Pressing one shows its own movements below. */}
      <div className="flex flex-wrap gap-3 mb-4">
        {boxes.map((b) => {
          const on = b.currency === currency;
          return (
            <button
              key={b.currency}
              type="button"
              aria-pressed={on}
              onClick={() => setCurrency(b.currency)}
              className={cn(
                "flex-1 min-w-44 md:max-w-72 text-start rounded-md border p-4 transition-colors",
                on ? "border-accent bg-accent-soft/50" : "border-line hover:bg-sunken",
              )}
            >
              <span className="flex items-center gap-2 text-2xs text-muted">
                <IconCash size={18} />
                {t(`cur.${b.currency}`)}
              </span>
              <span className={cn("block text-2xl font-medium leading-tight mt-1.5", b.amount < 0 && "text-danger")}>
                <Num>{money(b.amount, b.currency)}</Num>
              </span>
              <span className="block text-2xs text-muted mt-1">
                {b.amount < 0 ? (
                  <span className="text-danger">{t("cash.below")}</span>
                ) : b.countedOn ? (
                  <>
                    {t("cash.countedOn")} <Num>{formatDate(b.countedOn, locale)}</Num>
                  </>
                ) : (
                  t("cash.neverCounted")
                )}
              </span>
            </button>
          );
        })}
      </div>

      {canEdit && (
        <div className="flex flex-wrap gap-2 mb-6">
          <Button variant="primary" onClick={() => setJob("count")}>
            <IconCount size={18} />
            {t("cash.count")}
          </Button>
          <Button onClick={() => setJob("move")}>
            <IconMoneyIn size={18} />
            {t("cash.move")}
          </Button>
          {balances.length > 1 && (
            <Button onClick={() => setJob("exchange")}>
              <IconExchange size={18} />
              {t("cash.exchange")}
            </Button>
          )}
        </div>
      )}

      <DataTable
        rows={rows}
        columns={columns}
        rowKey={(l) => l.id}
        onRowClick={open}
        pageSize={30}
        exportName={`${t("cash.title")}-${currency}`}
        extra={<MonthSelect dates={mine.map((l) => l.date)} value={month} onChange={setMonth} />}
        emptyTitle={t("cash.empty")}
        emptyHint={t("cash.emptyHint")}
      />

      <EntryDrawer entry={entry} onClose={() => setEntry(null)} />
      {job === "count" && <CountWindow balances={balances} start={currency} onClose={() => setJob(null)} />}
      {job === "move" && <MoveWindow forms={forms} start={currency} onClose={() => setJob(null)} />}
      {job === "exchange" && <ExchangeWindow forms={forms} start={currency} onClose={() => setJob(null)} />}
      {windows}
    </>
  );
}

function EntryDrawer({ entry, onClose }: { entry: CashLine | null; onClose: () => void }) {
  const { t, locale } = useLocale();
  const canEdit = useCan("finance", "edit");
  const { pending, error, run } = useSave(onClose);
  const own = entry && entry.kind !== "payment" && entry.kind !== "expense";
  return (
    <Drawer
      open={entry !== null}
      onClose={onClose}
      title={entry ? t(`cash.k.${entry.kind}`) : ""}
      footer={
        entry && own && canEdit ? (
          <Button
            variant="danger"
            className="w-full"
            disabled={pending}
            onClick={() => run(() => deleteCashEntry(entry.id), "msg.deleted")}
          >
            {t(entry.kind === "exchange" ? "cash.deleteBoth" : "action.delete")}
          </Button>
        ) : undefined
      }
    >
      {entry && (
        <DrawerSection>
          <FormError>{error}</FormError>
          <DetailRow label={t("cash.change")}>
            <Num className="font-semibold">{formatMoney(entry.amount, entry.currency, locale)}</Num>
          </DetailRow>
          <DetailRow label={t("cash.after")}>
            <Num>{formatMoney(entry.balance, entry.currency, locale)}</Num>
          </DetailRow>
          <DetailRow label={t("label.date")}>
            <Num>{formatDate(entry.date, locale)}</Num>
          </DetailRow>
          {entry.label && (
            <DetailRow label={t("label.notes")}>
              <bdi>{entry.label}</bdi>
            </DetailRow>
          )}
          {entry.who && (
            <DetailRow label={t("cash.who")}>
              <bdi>{entry.who}</bdi>
            </DetailRow>
          )}
        </DrawerSection>
      )}
    </Drawer>
  );
}

function SaveCancel({ pending, label, onSave, onClose }: { pending: boolean; label?: string; onSave: () => void; onClose: () => void }) {
  const { t } = useLocale();
  return (
    <>
      <Button variant="primary" disabled={pending} onClick={onSave}>
        {label ?? t("action.save")}
      </Button>
      <Button variant="ghost" disabled={pending} onClick={onClose}>
        {t("action.cancel")}
      </Button>
    </>
  );
}

/** Count what is in the box; the difference from the books is worked out and written down. */
function CountWindow({ balances, start, onClose }: { balances: CashBalance[]; start: CurrencyCode; onClose: () => void }) {
  const { t, locale } = useLocale();
  const { pending, error, run } = useSave(onClose);
  const [currency, setCurrency] = useState(start);
  const [counted, setCounted] = useState<number | null>(null);
  const [note, setNote] = useState("");
  const expected = balances.find((b) => b.currency === currency)?.amount ?? 0;
  const gap = round2((counted ?? 0) - expected);
  const money = (n: number) => formatMoney(n, currency, locale);
  return (
    <RecordWindow
      open
      onClose={onClose}
      title={t("cash.count")}
      footer={
        <SaveCancel
          pending={pending || counted === null}
          onSave={() => run(() => countCash({ currency, counted: counted ?? 0, note }), "cash.countSaved")}
          onClose={onClose}
        />
      }
    >
      <div className="grid gap-5">
        <AmountRow
          label={t("cash.inBoxNow")}
          amount={counted ?? 0}
          onAmount={setCounted}
          currency={currency}
          onCurrency={(c) => {
            setCurrency(c);
            setCounted(null);
          }}
          currencies={balances.map((b) => ({ code: b.currency }))}
          autoFocus
        />
        <FormError>{error}</FormError>
        <dl className="grid gap-2 text-xs">
          <div className="flex justify-between gap-4">
            <dt className="text-muted">{t("cash.expected")}</dt>
            <dd>
              <Num>{money(expected)}</Num>
            </dd>
          </div>
          {counted !== null && (
            <div className="flex justify-between gap-4 font-semibold" aria-live="polite">
              <dt>{t(gap === 0 ? "cash.matches" : gap > 0 ? "cash.over" : "cash.short")}</dt>
              <dd className={gap === 0 ? "text-success" : "text-danger"}>
                <Num>{money(Math.abs(gap))}</Num>
              </dd>
            </div>
          )}
        </dl>
        {counted !== null && gap !== 0 && (
          <Field label={t("cash.whyGap")}>
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}
        <p className="text-2xs text-muted">{t("cash.countHint")}</p>
      </div>
    </RecordWindow>
  );
}

function MoveWindow({ forms, start, onClose }: { forms: MoneyForms; start: CurrencyCode; onClose: () => void }) {
  const { t } = useLocale();
  const { pending, error, setError, run } = useSave(onClose);
  const [form, setForm] = useState({ kind: "in" as "in" | "out", amount: 0, currency: start, date: today(), note: "" });
  const set = (next: Partial<typeof form>) => setForm((f) => ({ ...f, ...next }));
  function save() {
    if (!(form.amount > 0)) return setError(t("payment.enterAmount"));
    if (!form.note.trim()) return setError(t("cash.sayWhy"));
    run(() => moveCash(form));
  }
  return (
    <RecordWindow
      open
      onClose={onClose}
      title={t("cash.move")}
      footer={<SaveCancel pending={pending} onSave={save} onClose={onClose} />}
    >
      <div className="grid gap-5">
        <Choice
          label={t("cash.move")}
          value={form.kind}
          onChange={(kind) => set({ kind })}
          options={[
            { value: "in", label: t("cash.putIn") },
            { value: "out", label: t("cash.takeOut") },
          ]}
        />
        <AmountRow
          label={t("label.amount")}
          amount={form.amount}
          onAmount={(amount) => set({ amount })}
          currency={form.currency}
          onCurrency={(currency) => set({ currency })}
          currencies={forms.currencies}
          autoFocus
        />
        <FormError>{error}</FormError>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("cash.why")}>
            <Input
              value={form.note}
              placeholder={t(form.kind === "in" ? "cash.whyInExample" : "cash.whyOutExample")}
              onChange={(e) => set({ note: e.target.value })}
            />
          </Field>
          <Field label={t("label.date")}>
            <DateInput value={form.date} onChange={(date) => set({ date })} />
          </Field>
        </div>
        <p className="text-2xs text-muted">{t("cash.moveHint")}</p>
      </div>
    </RecordWindow>
  );
}

function ExchangeWindow({ forms, start, onClose }: { forms: MoneyForms; start: CurrencyCode; onClose: () => void }) {
  const { t } = useLocale();
  const { pending, error, setError, run } = useSave(onClose);
  const codes = forms.currencies.map((c) => c.code);
  const rate = (code: CurrencyCode) => forms.currencies.find((c) => c.code === code)?.rate ?? 1;
  const [form, setForm] = useState({
    date: today(),
    from: start,
    fromAmount: 0,
    to: codes.find((c) => c !== start) ?? start,
    toAmount: 0,
    note: "",
  });
  // Filled in at today's rate until the person types what they really got.
  const [typed, setTyped] = useState(false);
  const set = (next: Partial<typeof form>) =>
    setForm((f) => {
      const n = { ...f, ...next };
      if (!typed && next.toAmount === undefined) n.toAmount = round2((n.fromAmount * rate(n.from)) / rate(n.to));
      return n;
    });
  function save() {
    if (!(form.fromAmount > 0) || !(form.toAmount > 0)) return setError(t("payment.enterAmount"));
    run(() => exchangeCash(form));
  }
  return (
    <RecordWindow
      open
      onClose={onClose}
      title={t("cash.exchange")}
      footer={<SaveCancel pending={pending} onSave={save} onClose={onClose} />}
    >
      <div className="grid gap-5">
        <AmountRow
          label={t("cash.gave")}
          amount={form.fromAmount}
          onAmount={(fromAmount) => set({ fromAmount })}
          currency={form.from}
          onCurrency={(from) => set({ from, ...(from === form.to ? { to: form.from } : {}) })}
          currencies={forms.currencies}
          autoFocus
        />
        <AmountRow
          label={t("cash.got")}
          amount={form.toAmount}
          onAmount={(toAmount) => {
            setTyped(true);
            set({ toAmount });
          }}
          currency={form.to}
          onCurrency={(to) => set({ to, ...(to === form.from ? { from: form.to } : {}) })}
          currencies={forms.currencies}
        />
        <FormError>{error}</FormError>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label={t("label.date")}>
            <DateInput value={form.date} onChange={(date) => set({ date })} />
          </Field>
          <Field label={t("label.notes")}>
            <Input value={form.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>
        </div>
      </div>
    </RecordWindow>
  );
}
