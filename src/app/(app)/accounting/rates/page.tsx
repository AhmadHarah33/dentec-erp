import { snapshot } from "@/lib/data/repository";
import { requireAccess } from "@/lib/auth/server";
import { currenciesOf } from "@/lib/money-forms";
import { AccountingHeader } from "../header";
import { RatesForm } from "@/components/app/rates-form";

export default async function RatesPage() {
  await requireAccess("finance", "view");
  const db = await snapshot();
  // A currency with money or documents in it can be re-rated but not taken off the list.
  const used = [
    ...new Set([
      ...db.salesInvoices.map((i) => i.currency),
      ...db.quotes.map((q) => q.currency),
      ...db.purchaseOrders.map((o) => o.currency),
      ...db.payments.map((p) => p.currency),
      ...db.expenses.map((e) => e.currency),
      ...db.cashEntries.map((c) => c.currency),
    ]),
  ];
  return (
    <>
      <AccountingHeader title="rates.title" subtitle="rates.subtitle" />
      <RatesForm currencies={currenciesOf(db)} used={used} />
    </>
  );
}
