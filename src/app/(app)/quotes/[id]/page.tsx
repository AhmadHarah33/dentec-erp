import { notFound } from "next/navigation";
import { snapshot } from "@/lib/data/repository";
import { requireAccess } from "@/lib/auth/server";
import { getI18n } from "@/lib/i18n/server";
import { opensDocument } from "@/lib/permissions";
import { localName } from "@/lib/labels";
import { quoteState } from "@/lib/quotes";
import { QuoteDetailClient } from "./quote-detail-client";

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const member = await requireAccess("invoices", "own");
  const { id } = await params;
  const { locale } = await getI18n();
  const db = await snapshot();

  const quote = db.quotes.find((q) => q.id === id);
  if (!quote || !opensDocument({ id: member.user.id, role: member.role }, quote)) notFound();
  const customer = db.customers.find((c) => c.id === quote.customerId);
  const invoice = db.salesInvoices.find((i) => i.id === quote.invoiceId);
  const items = new Map(db.items.map((i) => [i.id, i]));

  return (
    <QuoteDetailClient
      quote={quote}
      state={quoteState(quote)}
      sellerName={db.users.find((u) => u.id === quote.sellerId)?.name ?? ""}
      customer={customer && { id: customer.id, name: customer.name, phone: customer.phone }}
      invoice={invoice && { id: invoice.id, number: invoice.number }}
      base={db.settings.baseCurrency}
      lineNames={quote.lines.map((l) => {
        const item = l.itemId ? items.get(l.itemId) : undefined;
        return { name: l.description || localName(item, locale), sku: item?.sku ?? "" };
      })}
    />
  );
}
