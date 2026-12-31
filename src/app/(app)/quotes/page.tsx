import { snapshot } from "@/lib/data/repository";
import { requireAccess } from "@/lib/auth/server";
import { getI18n } from "@/lib/i18n/server";
import { opensDocument } from "@/lib/permissions";
import { localName } from "@/lib/labels";
import { quoteState, quoteTotalBase } from "@/lib/quotes";
import { QuotesClient, type QuoteRow } from "./quotes-client";

export default async function QuotesPage() {
  const member = await requireAccess("invoices", "own");
  const { locale } = await getI18n();
  const db = await snapshot();
  const items = new Map(db.items.map((i) => [i.id, i]));

  const who = { id: member.user.id, role: member.role };
  const rows: QuoteRow[] = db.quotes
    .filter((q) => opensDocument(who, q))
    .map((quote) => ({
      quote,
      state: quoteState(quote),
      customerName: db.customers.find((c) => c.id === quote.customerId)?.name ?? "—",
      sellerName: db.users.find((u) => u.id === quote.sellerId)?.name ?? "",
      total: quoteTotalBase(quote),
      lineNames: quote.lines.map((l) => l.description || localName(l.itemId ? items.get(l.itemId) : undefined, locale)),
    }))
    .sort((a, b) => b.quote.date.localeCompare(a.quote.date) || b.quote.number.localeCompare(a.quote.number));

  return <QuotesClient rows={rows} currency={db.settings.baseCurrency} locale={locale} />;
}
