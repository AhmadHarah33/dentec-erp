import { notFound, redirect } from "next/navigation";
import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { buildStockIndex, onHand } from "@/lib/stock";
import { DocumentEditor } from "@/components/app/document-editor";
import { requireAccess } from "@/lib/auth/server";
import { isOpen } from "@/lib/quotes";
import { withoutCost } from "@/lib/permissions";

export default async function EditQuotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const member = await requireAccess("invoices", "limited");
  const { id } = await params;
  const { locale } = await getI18n();
  const db = await snapshot();

  const quote = db.quotes.find((q) => q.id === id);
  if (!quote) notFound();
  if (!isOpen(quote)) redirect(`/quotes/${id}`);

  const index = buildStockIndex(db.stockMoves);
  const stock: Record<string, number> = {};
  for (const item of db.items) {
    stock[item.id] = onHand(index, item.id, quote.warehouseId);
  }

  return (
    <DocumentEditor
      kind="quote"
      docId={quote.id}
      initial={{
        partyId: quote.customerId,
        warehouseId: quote.warehouseId,
        date: quote.date,
        secondDate: quote.validUntil,
        currency: quote.currency,
        fxRate: quote.fxRate,
        discountKind: quote.discountKind,
        discountValue: quote.discountValue,
        lines: quote.lines,
        notes: quote.notes,
      }}
      parties={db.customers.map((c) => ({ id: c.id, name: c.name }))}
      items={withoutCost(db.items.filter((i) => i.active), member.role)}
      warehouses={db.warehouses.filter((w) => w.active)}
      settings={db.settings}
      onHand={stock}
      locale={locale}
    />
  );
}
