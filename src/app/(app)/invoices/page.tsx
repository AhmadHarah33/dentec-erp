import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { invoiceOutstanding, invoiceOwnFigures, invoiceTotalBase } from "@/lib/queries";
import { paymentForms } from "@/lib/money-forms";
import { opensDocument } from "@/lib/permissions";
import { localName } from "@/lib/labels";
import { InvoicesClient, type InvoiceRow } from "./invoices-client";
import { requireAccess } from "@/lib/auth/server";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const member = await requireAccess("invoices", "own");
  const { locale } = await getI18n();
  const { status } = await searchParams;
  const db = await snapshot();

  const itemById = new Map(db.items.map((i) => [i.id, i]));

  const who = { id: member.user.id, role: member.role };
  const rows: InvoiceRow[] = db.salesInvoices
    .filter((i) => opensDocument(who, i))
    .map((invoice) => ({
      invoice,
      customerName: db.customers.find((c) => c.id === invoice.customerId)?.name ?? "—",
      sellerName: db.users.find((u) => u.id === invoice.sellerId)?.name ?? "",
      total: invoiceTotalBase(invoice),
      outstanding: invoiceOutstanding(invoice, db.payments),
      own: invoiceOwnFigures(invoice, db.payments),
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
      forms={paymentForms(db, member.role, rows.map((r) => r.invoice.id))}
      startStatus={status === "overdue" || status === "draft" ? status : ""}
      currency={db.settings.baseCurrency}
      locale={locale}
    />
  );
}
