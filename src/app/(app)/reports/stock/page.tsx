import { snapshot } from "@/lib/data/repository";
import { requireAccess } from "@/lib/auth/server";
import { getI18n } from "@/lib/i18n/server";
import { seesCost, withoutCost } from "@/lib/permissions";
import { localName } from "@/lib/labels";
import { stockReport } from "@/lib/reports";
import { ReportsHeader } from "../header";
import { StockClient } from "./stock-client";

export default async function StockReportPage() {
  const member = await requireAccess("reports", "limited");
  const full = seesCost(member.role);
  const { locale } = await getI18n();
  const db = await snapshot();
  const items = new Map(db.items.map((i) => [i.id, i]));
  const rows = stockReport({ items: withoutCost(db.items, member.role), stockMoves: db.stockMoves }).map((r) => {
    const item = items.get(r.id)!;
    return { ...r, name: localName(item, locale), sku: item.sku, type: item.itemType };
  });
  return (
    <>
      <ReportsHeader title="report.stock" subtitle="report.stockHint" full={full} />
      <StockClient rows={rows} currency={db.settings.baseCurrency} full={full} />
    </>
  );
}
