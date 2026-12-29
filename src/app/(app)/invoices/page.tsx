import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { invoiceOutstanding, invoiceTotalBase } from "@/lib/queries";
import { localName } from "@/lib/labels";
import { InvoicesClient, type InvoiceRow } from "./invoices-client";
import { requireAccess } from "@/lib/auth/server";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requireAccess("invoices", "view");
  const { locale } = await getI18n();
  const { status } = await searchParams;
  const db = await snapshot();

  const itemById = new Map(db.items.map((i) => [i.id, i]));

  const rows: InvoiceRow[] = db.salesInvoices
    .map((invoice) => ({
      invoice,
      customerName: db.customers.find((c) => c.id === invoice.customerId)?.name ?? "—",
      total: invoiceTotalBase(invoice),
      outstanding: invoiceOutstanding(invoice, db.payments),
      lineNames: invoice.lines.map(
        (l) => l.description || localName(l.itemId ? itemById.get(l.itemId) : undefined, locale),
      ),
    }))
    .sort((a, b) =>
      a.invoice.date === b.invoice.date
        ? b.invoice.number.localeCompare(a.invoice.number)
        : a.invoice.date < b.invoice.date
          ? 1
          : -1,
    );

  return (
    <InvoicesClient
      rows={rows}
      startStatus={status === "overdue" || status === "draft" ? status : ""}
      currency={db.settings.baseCurrency}
      locale={locale}
    />
  );
}
