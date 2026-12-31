"use client";

import { useCallback, useMemo, useState, useTransition, type ReactNode } from "react";
import type { CurrencyCode, Expense, ExpenseCategory, Payment, PaymentMethod } from "@/lib/data/types";
import type { MessageKey } from "@/lib/i18n";
import type { MoneyForms } from "@/lib/money-forms";
import { deletePayment, deleteExpense, saveExpense, savePayment } from "@/app/actions/finance";
import type { Result } from "@/app/actions/shared";
import { useLocale } from "@/lib/i18n/context";
import { formatDate, today } from "@/lib/dates";
import { EXPENSE_CATEGORIES, PAYMENT_METHODS } from "@/lib/labels";
import { formatMoney, round2, toBase } from "@/lib/money";
import { cn } from "@/lib/cn";
import { isTouch } from "@/lib/touch";
import { RateField } from "@/components/app/rate-field";
import { Choice } from "@/components/ui/choice";
import { DateInput } from "@/components/ui/date-input";
import { IconChevronDown } from "@/components/ui/icons";
import { Confirm } from "@/components/ui/modal";
import { Picker } from "@/components/ui/picker";
import { Button, Field, Input, Num, Select } from "@/components/ui/primitives";
import { RecordWindow } from "@/components/ui/record-window";
import { useToast } from "@/components/ui/toast";

/* ------------------------------------------------------------------ */
/* What the money windows share                                        */
/* ------------------------------------------------------------------ */

/** The figure first and largest: it is what the person came to type. */
export function AmountRow({
  amount,
  onAmount,
  currency,
  onCurrency,
  currencies,
  label,
  autoFocus,
  fixedCurrency,
}: {
  amount: number;
  onAmount: (n: number) => void;
  currency: CurrencyCode;
  onCurrency: (c: CurrencyCode) => void;
  currencies: { code: CurrencyCode }[];
  label: string;
  autoFocus?: boolean;
  fixedCurrency?: boolean;
}) {
  const { t } = useLocale();
  return (
    <div className="flex items-end gap-3 pb-4 hairline-b">
      <label className="flex-1 min-w-0">
        <span className="block text-2xs text-muted mb-1">{label}</span>
        <input
          type="number"
          inputMode="decimal"
          step="any"
          min={0}
          autoFocus={autoFocus && !isTouch()}
          value={amount || ""}
          placeholder="0"
          onChange={(e) => onAmount(e.target.valueAsNumber || 0)}
          className="num w-full bg-transparent text-2xl font-semibold rtl:text-end outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none placeholder:text-faint"
        />
      </label>
      {currencies.length > 1 && !fixedCurrency ? (
        <Select
          value={currency}
          onChange={(e) => onCurrency(e.target.value as CurrencyCode)}
          aria-label={t("label.currency")}
          className="w-44 shrink-0"
        >
          {currencies.map((c) => (
            <option key={c.code} value={c.code}>
              {t(`cur.${c.code}`)}
            </option>
          ))}
        </Select>
      ) : (
        <span className="text-sm text-muted pb-1">{t(`cur.${currency}`)}</span>
      )}
    </div>
  );
}

/** Buttons at the foot of every money window: save, cancel, and delete on its own side. */
function Foot({
  pending,
  onSave,
  onClose,
  onDelete,
}: {
  pending: boolean;
  onSave: () => void;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const { t } = useLocale();
  return (
    <>
      <Button variant="primary" onClick={onSave} disabled={pending}>
        {t("action.save")}
      </Button>
      <Button variant="ghost" onClick={onClose} disabled={pending}>
        {t("action.cancel")}
      </Button>
      {onDelete && (
        <Button variant="danger" onClick={onDelete} disabled={pending} className="sm:ms-auto">
          {t("action.delete")}
        </Button>
      )}
    </>
  );
}

export function FormError({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="text-xs text-danger bg-danger-soft rounded-sm px-3 py-2">
      {children}
    </p>
  );
}

/** Save, say so, close; or keep the window open and say what is wrong. */
export function useSave(onDone: () => void) {
  const { t } = useLocale();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const run = (action: () => Promise<Result<unknown>>, said: MessageKey = "msg.saved") => {
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) return setError(t(result.errorKey as MessageKey));
      toast(t(said));
      onDone();
    });
  };
  return { pending, error, setError, run };
}

/* ------------------------------------------------------------------ */
/* Payment                                                             */
/* ------------------------------------------------------------------ */

type PaymentDraft = Omit<Payment, "id" | "createdAt" | "updatedAt">;

const newPayment = (data: MoneyForms, over: Partial<PaymentDraft> = {}): PaymentDraft => ({
  date: today(),
  direction: "in",
  partyType: "customer",
  partyId: "",
  invoiceId: null,
  amount: 0,
  currency: data.base,
  fxRate: 1,
  method: "cash",
  reference: "",
  note: "",
  ...over,
});

/**
 * Money received from a customer or paid to a supplier. Choosing the invoice
 * fills in what is still owed; paying in another currency converts it.
 */
function PaymentForm({
  data,
  payment,
  start,
  locked,
  onClose,
}: {
  data: MoneyForms;
  payment: Payment | null;
  start: Partial<PaymentDraft>;
  /** Opened from an invoice: who and which one are already settled. */
  locked: boolean;
  onClose: () => void;
}) {
  const { t, locale } = useLocale();
  const { pending, error, setError, run } = useSave(onClose);
  const [form, setForm] = useState<PaymentDraft>(() => payment ?? newPayment(data, start));
  const [deleting, setDeleting] = useState(false);
  const set = (next: Partial<PaymentDraft>) => setForm((f) => ({ ...f, ...next }));
  const base = (n: number) => formatMoney(n, data.base, locale);

  const parties = form.partyType === "customer" ? data.customers : data.suppliers;
  const party = parties.find((p) => p.id === form.partyId);
  const invoices = data.invoices.filter(
    (i) => i.customerId === form.partyId && (i.owed > 0.005 || i.id === form.invoiceId),
  );
  const invoice = data.invoices.find((i) => i.id === form.invoiceId);
  // What this payment may still cover: its own amount counts as unpaid while it is edited.
  const owedOn = (id: string | null) => {
    const row = data.invoices.find((i) => i.id === id);
    if (!row) return 0;
    return round2(row.owed + (payment && payment.invoiceId === id ? toBase(payment.amount, payment.fxRate) : 0));
  };
  const rateOf = (code: CurrencyCode) =>
    invoice?.currency === code ? invoice.fxRate : (data.currencies.find((c) => c.code === code)?.rate ?? 1);
  const inCurrency = (n: number, rate: number) => round2(n / (rate || 1));

  function chooseInvoice(id: string) {
    const row = data.invoices.find((i) => i.id === id);
    if (!row) return set({ invoiceId: null });
    set({ invoiceId: id, currency: row.currency, fxRate: row.fxRate, amount: inCurrency(owedOn(id), row.fxRate) });
  }

  function chooseCurrency(code: CurrencyCode) {
    const fxRate = rateOf(code);
    // The same money in the other currency, so the debt still closes exactly.
    set({ currency: code, fxRate, amount: form.amount ? inCurrency(form.amount * form.fxRate, fxRate) : 0 });
  }

  function save() {
    if (!form.partyId) return setError(t(form.partyType === "customer" ? "payment.chooseCustomer" : "payment.chooseSupplier"));
    if (!(form.amount > 0)) return setError(t("payment.enterAmount"));
    run(() => savePayment(payment?.id ?? null, form));
  }

  return (
    <RecordWindow
      open
      onClose={onClose}
      title={payment ? t("payment.edit") : t("payment.new")}
      footer={
        <Foot pending={pending} onSave={save} onClose={onClose} onDelete={payment ? () => setDeleting(true) : undefined} />
      }
    >
      <div className="grid gap-5">
        {!locked && (
          <Choice
            label={t("label.type")}
            value={form.direction}
            onChange={(direction) =>
              set({
                direction,
                // Money in is nearly always a customer and out a supplier.
                ...(form.partyId ? {} : { partyType: direction === "in" ? "customer" : "supplier" }),
              })
            }
            options={[
              { value: "in", label: t("payment.received") },
              { value: "out", label: t("payment.paidOut") },
            ]}
          />
        )}
        <AmountRow
          label={t("label.amount")}
          amount={form.amount}
          onAmount={(amount) => set({ amount })}
          currency={form.currency}
          onCurrency={chooseCurrency}
          currencies={data.currencies}
          autoFocus={locked}
        />
        <FormError>{error}</FormError>

        <div className="grid sm:grid-cols-2 gap-x-4 gap-y-4">
          {!locked && (
            <>
              <Field label={t("payment.with")}>
                <Select
                  value={form.partyType}
                  onChange={(e) => set({ partyType: e.target.value as "customer" | "supplier", partyId: "", invoiceId: null })}
                >
                  <option value="customer">{t("label.customer")}</option>
                  <option value="supplier">{t("label.supplier")}</option>
                </Select>
              </Field>
              <Field
                label={t(form.partyType === "customer" ? "label.customer" : "label.supplier")}
                hint={
                  party && Math.abs(party.balance) > 0.005
                    ? `${t(form.partyType === "customer" ? "payment.owesUs" : "payment.weOwe")} ${base(party.balance)}`
                    : undefined
                }
              >
                <Picker
                  label={t(form.partyType === "customer" ? "label.customer" : "label.supplier")}
                  value={form.partyId}
                  onChange={(partyId) => set({ partyId, invoiceId: null })}
                  options={parties.map((p) => ({
                    value: p.id,
                    label: p.name,
                    hint: Math.abs(p.balance) > 0.005 ? <Num>{base(p.balance)}</Num> : undefined,
                  }))}
                  className="flex w-full items-center justify-between gap-2 hit h-9 rounded-sm border border-line-strong bg-surface px-3 text-sm md:text-xs hover:border-faint"
                >
                  <span className={cn("truncate", !party && "text-faint")}>
                    <bdi>{party?.name ?? t("label.choose")}</bdi>
                  </span>
                  <IconChevronDown size={16} className="shrink-0 text-muted" />
                </Picker>
              </Field>
            </>
          )}
          {!locked && form.partyType === "customer" && form.direction === "in" && (invoices.length > 0 || invoice) && (
            <Field label={t("payment.forInvoice")} className="sm:col-span-2" hint={t("payment.forInvoiceHint")}>
              <Select value={form.invoiceId ?? ""} onChange={(e) => chooseInvoice(e.target.value)}>
                <option value="">{t("payment.onAccount")}</option>
                {invoices.map((i) => (
                  <option key={i.id} value={i.id}>
                    {`${i.number} · ${t("payment.stillOwed")} ${base(owedOn(i.id))} · ${formatDate(i.dueDate, locale)}`}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          {form.currency !== data.base && (
            <>
              <RateField code={form.currency} base={data.base} rate={form.fxRate} onChange={(fxRate) => set({ fxRate })} />
              <Field label={t("money.worth", { c: t(`cur.${data.base}`) })}>
                <p className="flex items-center h-9 text-sm font-semibold">
                  <Num>{base(toBase(form.amount, form.fxRate))}</Num>
                </p>
              </Field>
            </>
          )}
          <Field label={t("label.method")} className="sm:col-span-2">
            <Choice
              label={t("label.method")}
              value={form.method}
              onChange={(method) => set({ method })}
              options={PAYMENT_METHODS.map((m) => ({ value: m as PaymentMethod, label: t(`method.${m}`) }))}
            />
          </Field>
          <Field label={t("label.date")}>
            <DateInput value={form.date} onChange={(date) => set({ date })} />
          </Field>
          <Field label={t("payment.reference")}>
            <Input value={form.reference} onChange={(e) => set({ reference: e.target.value })} />
          </Field>
          <Field label={t("label.notes")} className="sm:col-span-2">
            <Input value={form.note} onChange={(e) => set({ note: e.target.value })} />
          </Field>
        </div>
      </div>
      <Confirm
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={() => run(() => deletePayment(payment!.id), "msg.deleted")}
        title={t("payment.delete")}
        message={t("payment.deleteHint")}
        confirmLabel={t("action.delete")}
        pending={pending}
      />
    </RecordWindow>
  );
}

/* ------------------------------------------------------------------ */
/* Expense                                                             */
/* ------------------------------------------------------------------ */

type ExpenseDraft = Omit<Expense, "id" | "createdAt" | "updatedAt" | "category"> & { category: ExpenseCategory | "" };

function ExpenseForm({ data, expense, onClose }: { data: MoneyForms; expense: Expense | null; onClose: () => void }) {
  const { t, locale } = useLocale();
  const { pending, error, setError, run } = useSave(onClose);
  const [form, setForm] = useState<ExpenseDraft>(
    () =>
      expense ?? {
        date: today(),
        category: "",
        amount: 0,
        currency: data.base,
        fxRate: 1,
        method: "cash",
        description: "",
        spentById: null,
      },
  );
  const [deleting, setDeleting] = useState(false);
  const set = (next: Partial<ExpenseDraft>) => setForm((f) => ({ ...f, ...next }));

  function save() {
    if (!(form.amount > 0)) return setError(t("payment.enterAmount"));
    if (!form.category) return setError(t("expense.chooseCategory"));
    // The kind of expense says enough when nobody writes more.
    const category = form.category;
    const description = form.description.trim() || t(`expense.${category}`);
    run(() => saveExpense(expense?.id ?? null, { ...form, category, description }));
  }

  // Someone who has left still shows on what they spent.
  const known = data.people.some((p) => p.id === form.spentById);
  return (
    <RecordWindow
      open
      onClose={onClose}
      title={expense ? t("expense.edit") : t("page.accounting.newExpense")}
      footer={
        <Foot pending={pending} onSave={save} onClose={onClose} onDelete={expense ? () => setDeleting(true) : undefined} />
      }
    >
      <div className="grid gap-5">
        <AmountRow
          label={t("label.amount")}
          amount={form.amount}
          onAmount={(amount) => set({ amount })}
          currency={form.currency}
          onCurrency={(currency) =>
            set({ currency, fxRate: data.currencies.find((c) => c.code === currency)?.rate ?? 1 })
          }
          currencies={data.currencies}
          autoFocus
        />
        <FormError>{error}</FormError>
        <Field label={t("expense.what")}>
          <Choice
            label={t("expense.what")}
            value={form.category}
            onChange={(category) => set({ category })}
            options={EXPENSE_CATEGORIES.map((c) => ({ value: c, label: t(`expense.${c}`) }))}
          />
        </Field>
        <div className="grid sm:grid-cols-2 gap-x-4 gap-y-4">
          <Field label={t("label.description")} className="sm:col-span-2">
            <Input
              value={form.description}
              placeholder={t("expense.example")}
              onChange={(e) => set({ description: e.target.value })}
            />
          </Field>
          <Field label={t("expense.who")}>
            <Select value={form.spentById ?? ""} onChange={(e) => set({ spentById: e.target.value || null })}>
              <option value="">{t("expense.company")}</option>
              {form.spentById && !known && <option value={form.spentById}>{t("expense.formerPerson")}</option>}
              {data.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("label.date")}>
            <DateInput value={form.date} onChange={(date) => set({ date })} />
          </Field>
          <Field label={t("label.method")} className="sm:col-span-2">
            <Choice
              label={t("label.method")}
              value={form.method}
              onChange={(method) => set({ method })}
              options={PAYMENT_METHODS.map((m) => ({ value: m as PaymentMethod, label: t(`method.${m}`) }))}
            />
          </Field>
          {form.currency !== data.base && (
            <>
              <RateField code={form.currency} base={data.base} rate={form.fxRate} onChange={(fxRate) => set({ fxRate })} />
              <Field label={t("money.worth", { c: t(`cur.${data.base}`) })}>
                <p className="flex items-center h-9 text-sm font-semibold">
                  <Num>{formatMoney(toBase(form.amount, form.fxRate), data.base, locale)}</Num>
                </p>
              </Field>
            </>
          )}
        </div>
      </div>
      <Confirm
        open={deleting}
        onClose={() => setDeleting(false)}
        onConfirm={() => run(() => deleteExpense(expense!.id), "msg.deleted")}
        title={t("expense.delete")}
        message={t("payment.deleteHint")}
        confirmLabel={t("action.delete")}
        pending={pending}
      />
    </RecordWindow>
  );
}

/* ------------------------------------------------------------------ */
/* Opening them                                                        */
/* ------------------------------------------------------------------ */

type Opened =
  | { kind: "payment"; key: number; payment: Payment | null; start: Partial<PaymentDraft>; locked: boolean }
  | { kind: "expense"; key: number; expense: Expense | null };

/**
 * The payment and expense windows, for any page that has `moneyForms(db)`:
 * put `windows` on the page and call the openers.
 */
export function useMoneyWindows(data: MoneyForms) {
  const [open, setOpen] = useState<Opened | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const openers = useMemo(
    () => ({
      openPayment: (payment: Payment | null, start: Partial<PaymentDraft> = {}, locked = false) =>
        setOpen({ kind: "payment", key: Date.now(), payment, start, locked }),
      openExpense: (expense: Expense | null) => setOpen({ kind: "expense", key: Date.now(), expense }),
    }),
    [],
  );
  const windows =
    open?.kind === "payment" ? (
      <PaymentForm key={open.key} data={data} payment={open.payment} start={open.start} locked={open.locked} onClose={close} />
    ) : open ? (
      <ExpenseForm key={open.key} data={data} expense={open.expense} onClose={close} />
    ) : null;
  return { ...openers, windows };
}
