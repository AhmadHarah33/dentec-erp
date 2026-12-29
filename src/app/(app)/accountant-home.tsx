import type { Database } from "@/lib/data/types";
import { cashMove, expensesByType, forgottenRepairs, unpaidInvoices } from "@/lib/accountant";
import { getI18n } from "@/lib/i18n/server";
import { round2 } from "@/lib/money";
import { addDays, formatMonth, startOfMonth, today } from "@/lib/dates";
import { PeriodToggle, QuickAction } from "@/components/ui/dashboard";
import { IconCart, IconDocument, IconReceipt, IconUsers } from "@/components/ui/icons";
import { Reminders } from "@/components/app/manager-dashboard";
import {
  CashPanel,
  ExpensePanel,
  ForgottenPanel,
  OwedPanel,
  RatesPanel,
} from "@/components/app/accountant-dashboard";

const OWED_SHOWN = 8;

/** The accountant's home page: who must pay, and is everything recorded. */
export async function AccountantHome({ db, period }: { db: Database; period?: string }) {
  const { locale, t } = await getI18n();
  const currency = db.settings.baseCurrency;
  const now = today();
  const month = startOfMonth(now);
  const span = period === "week" || period === "month" ? period : "day";

  const owed = unpaidInvoices(db, now);
  const sum = (rows: typeof owed) => round2(rows.reduce((s, r) => s + r.amount, 0));
  const customerName = (id: string) => db.customers.find((c) => c.id === id)?.name ?? "—";

  return (
    <div className="grid gap-5 lg:gap-6">
      <Reminders
        rows={[
          {
            n: db.salesInvoices.filter((i) => i.status === "draft").length,
            label: t("home.draftInvoices"),
            href: "/invoices?status=draft",
            dot: "bg-info",
          },
          {
            n: db.purchaseOrders.filter((p) => p.status === "ordered" || p.status === "partial").length,
            label: t("dash.pendingPurchases"),
            href: "/purchases",
            dot: "bg-info",
          },
        ]}
      />

      {/* Recorded all day long, so on a desktop too. */}
      <div className="grid grid-cols-4 gap-1 lg:flex lg:gap-2">
        <QuickAction href="/accounting/expenses?new=expense" label={t("home.expense")} tone="danger" icon={<IconReceipt size={22} />} />
        <QuickAction href="/invoices/new" label={t("home.invoice")} tone="info" icon={<IconDocument size={22} />} />
        <QuickAction href="/purchases/new" label={t("dash.newPurchase")} tone="warn" icon={<IconCart size={22} />} />
        <QuickAction href="/customers" label={t("nav.customers")} tone="success" icon={<IconUsers size={22} />} />
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-5 lg:gap-6 items-start">
        <div className="min-w-0 grid gap-5 lg:gap-6">
          <OwedPanel
            rows={owed.slice(0, OWED_SHOWN).map(({ invoice, amount, late }) => ({
              id: invoice.id,
              number: invoice.number,
              customer: customerName(invoice.customerId),
              amount,
              due: invoice.dueDate,
              late,
            }))}
            count={owed.length}
            total={sum(owed)}
            overdue={sum(owed.filter((r) => r.late > 0))}
            currency={currency}
          />
          <ForgottenPanel
            rows={forgottenRepairs(db).map(({ job, value }) => ({
              id: job.id,
              name: job.machineLabel || job.reportedFault || job.number,
              customer: customerName(job.customerId),
              value,
              date: job.date,
            }))}
            currency={currency}
          />
          <CashPanel
            cash={cashMove(db, span === "day" ? now : span === "week" ? addDays(now, -6) : month, now)}
            currency={currency}
            action={
              <PeriodToggle
                param="period"
                value={span}
                ariaLabel={t("acc.cash")}
                options={[
                  { value: "day", label: t("acc.day") },
                  { value: "week", label: t("acc.week") },
                  { value: "month", label: t("mgr.period.1") },
                ]}
              />
            }
          />
        </div>
        <div className="min-w-0 grid gap-5 lg:gap-6">
          <ExpensePanel rows={expensesByType(db, month, now)} month={formatMonth(month, locale)} currency={currency} />
          <RatesPanel base={currency} currencies={db.settings.currencies} />
        </div>
      </div>
    </div>
  );
}
