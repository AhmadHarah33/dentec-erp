import { notFound, redirect } from "next/navigation";
import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { buildStockIndex, onHand } from "@/lib/stock";
import { DocumentEditor } from "@/components/app/document-editor";
import { requireAccess } from "@/lib/auth/server";

export default async function EditPurchasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireAccess("purchasing", "edit");
  const { id } = await params;
  const { locale } = await getI18n();
  const db = await snapshot();

  const order = db.purchaseOrders.find((o) => o.id === id);
  if (!order) notFound();
  if (order.status !== "draft" && order.status !== "ordered") redirect(`/purchases/${id}`);

  const index = buildStockIndex(db.stockMoves);
  const stock: Record<string, number> = {};
  for (const item of db.items) {
    stock[item.id] = onHand(index, item.id, order.warehouseId);
  }

  return (
    <DocumentEditor
      kind="purchase"
      docId={order.id}
      initial={{
        partyId: order.supplierId,
        warehouseId: order.warehouseId,
        date: order.date,
        secondDate: order.expectedDate,
        currency: order.currency,
        fxRate: order.fxRate,
        discountKind: order.discountKind,
        discountValue: order.discountValue,
        lines: order.lines,
        notes: order.notes,
        sellerId: null,
      }}
      parties={db.suppliers.map((c) => ({ id: c.id, name: c.name }))}
      items={db.items.filter((i) => i.active)}
      warehouses={db.warehouses.filter((w) => w.active)}
      settings={db.settings}
      onHand={stock}
      locale={locale}
      orderStatus={order.status}
    />
  );
}
