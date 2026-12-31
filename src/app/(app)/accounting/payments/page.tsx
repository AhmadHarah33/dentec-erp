import { snapshot } from "@/lib/data/repository";
import { requireAccess } from "@/lib/auth/server";
import { moneyForms } from "@/lib/money-forms";
import { PaymentsClient } from "./payments-client";

export default async function PaymentsPage() {
  await requireAccess("finance", "view");
  const db = await snapshot();
  const names = new Map([...db.customers, ...db.suppliers].map((p) => [p.id, p.name]));
  const numbers = new Map(db.salesInvoices.map((i) => [i.id, i.number]));
  const rows = db.payments
    .map((payment) => ({
      payment,
      party: names.get(payment.partyId) ?? "—",
      invoice: payment.invoiceId ? (numbers.get(payment.invoiceId) ?? "") : "",
    }))
    .sort((a, b) => b.payment.date.localeCompare(a.payment.date) || b.payment.createdAt.localeCompare(a.payment.createdAt));
  return <PaymentsClient rows={rows} forms={moneyForms(db)} />;
}
