import type { Database } from "@/lib/data/types";
import { getI18n } from "@/lib/i18n/server";
import { localName } from "@/lib/labels";
import { overdueInvoices } from "@/lib/queries";
import { fold, openDrafts, QUIET_DAYS, quietCustomers, sellable } from "@/lib/sales";
import { openQuotes } from "@/lib/quotes";
import { daysBetween, today } from "@/lib/dates";
import { QuickAction } from "@/components/ui/dashboard";
import { IconDocument, IconQuote, IconTooth, IconUsers } from "@/components/ui/icons";
import { Reminders } from "@/components/app/manager-dashboard";
import { DraftsPanel, QuietPanel, QuotesPanel, StockPanel } from "@/components/app/sales-dashboard";

const QUOTES_SHOWN = 6;
const DRAFTS_SHOWN = 5;
const QUIET_SHOWN = 6;

/**
 * The sales home page: do we have it, which offers wait, whom to call.
 * Cost never leaves the server here. There is no "my sales": an invoice does
 * not record who sold it.
 */
export async function SalesHome({ db }: { db: Database }) {
  const { locale, t } = await getI18n();
  const currency = db.settings.baseCurrency;
  const now = today();
  const quotes = openQuotes(db, now);
  const customerName = (id: string) => db.customers.find((c) => c.id === id)?.name ?? "—";
  const drafts = openDrafts(db, now);
  const quiet = quietCustomers(db, now);
  const items = new Map(db.items.map((i) => [i.id, i]));

  return (
    <div className="grid gap-5 lg:gap-6">
      <Reminders
        rows={[
          { n: overdueInvoices(db).length, label: t("mgr.r.overdue"), href: "/invoices?status=overdue", dot: "bg-danger" },
          {
            n: db.serviceJobs.filter((j) => j.status === "done").length,
            label: t("home.jobsReady"),
            href: "/service",
            dot: "bg-success",
          },
        ]}
      />

      <div className="grid grid-cols-4 gap-1 lg:flex lg:gap-2">
        <QuickAction href="/quotes/new" label={t("quote.short")} tone="warn" icon={<IconQuote size={22} />} />
        <QuickAction href="/invoices/new" label={t("home.invoice")} tone="info" icon={<IconDocument size={22} />} />
        <QuickAction
          href="/customers?new=customer"
          label={t("page.customers.new")}
          tone="success"
          icon={<IconUsers size={22} />}
        />
        <QuickAction href="/products" label={t("nav.products")} tone="danger" icon={<IconTooth size={22} />} />
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-5 lg:gap-6 items-start">
        <div className="min-w-0 grid gap-5 lg:gap-6">
          <StockPanel
            rows={sellable(db, now).map(({ itemId, qty, health, coming }) => {
              const i = items.get(itemId)!;
              return {
                id: itemId,
                name: localName(i, locale),
                sku: i.sku,
                price: i.price,
                qty,
                health,
                coming: coming && { qty: coming.qty, inDays: daysBetween(now, coming.date) },
                href: i.itemType === "spare_part" ? "/spare-parts" : "/products",
                words: fold(`${i.nameAr} ${i.nameTr} ${i.sku} ${i.brand} ${i.model} ${i.barcode}`),
              };
            })}
            currency={currency}
          />
          <QuotesPanel
            rows={quotes.slice(0, QUOTES_SHOWN).map(({ quote, total, state, daysLeft }) => ({
              id: quote.id,
              number: quote.number,
              customer: customerName(quote.customerId),
              total,
              state,
              daysLeft,
            }))}
            count={quotes.length}
            currency={currency}
          />
          <DraftsPanel
            rows={drafts.slice(0, DRAFTS_SHOWN).map(({ invoice, total, days }) => ({
              id: invoice.id,
              number: invoice.number,
              customer: customerName(invoice.customerId),
              total,
              days,
            }))}
            count={drafts.length}
            currency={currency}
          />
        </div>
        <QuietPanel
          rows={quiet.slice(0, QUIET_SHOWN).map(({ customer, last, overdue }) => ({
            id: customer.id,
            name: customer.name,
            phone: customer.phone,
            last,
            overdue,
          }))}
          count={quiet.length}
          after={QUIET_DAYS}
          currency={currency}
        />
      </div>
    </div>
  );
}
