import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { buildStockIndex, onHand } from "@/lib/stock";
import { DocumentEditor } from "@/components/app/document-editor";
import { blankDoc, sellerChoices } from "@/lib/doc-defaults";
import { requireAccess } from "@/lib/auth/server";
import { can, withoutCost } from "@/lib/permissions";

export default async function NewQuotePage({
  searchParams,
}: {
  searchParams: Promise<{ customer?: string }>;
}) {
  const member = await requireAccess("invoices", "draft");
  const { customer } = await searchParams;
  const { locale } = await getI18n();
  const db = await snapshot();

  const defaultWarehouse = db.warehouses.find((w) => w.isDefault) ?? db.warehouses[0];
  const index = buildStockIndex(db.stockMoves);

  // On-hand in the default warehouse, so the writer sees when an offer
  // promises more than is there.
  const stock: Record<string, number> = {};
  for (const item of db.items) {
    stock[item.id] = onHand(index, item.id, defaultWarehouse?.id);
  }

  return (
    <DocumentEditor
      kind="quote"
      docId={null}
      initial={blankDoc("quote", db.settings, defaultWarehouse?.id ?? "", customer ?? "", member.user.id)}
      parties={db.customers
        .filter((c) => c.active)
        .map((c) => ({ id: c.id, name: c.name }))}
      items={withoutCost(db.items.filter((i) => i.active), member.role)}
      warehouses={db.warehouses.filter((w) => w.active)}
      settings={db.settings}
      sellers={can(member.role, "invoices", "edit") ? sellerChoices(db.users) : undefined}
      onHand={stock}
      locale={locale}
    />
  );
}
