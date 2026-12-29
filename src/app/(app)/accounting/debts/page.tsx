import { snapshot } from "@/lib/data/repository";
import { requireAccess } from "@/lib/auth/server";
import { moneyForms } from "@/lib/money-forms";
import { agingByCustomer, supplierBalance, purchaseTotalBase, paymentBase } from "@/lib/queries";
import { round2 } from "@/lib/money";
import { DebtsClient } from "./debts-client";

export default async function DebtsPage({ searchParams }: { searchParams: Promise<{ side?: string }> }) {
  await requireAccess("finance", "view");
  const { side } = await searchParams;
  const db = await snapshot();
  const phone = new Map(db.customers.map((c) => [c.id, c.phone]));

  const suppliers = db.suppliers
    .map((s) => {
      const orders = db.purchaseOrders.filter((o) => o.supplierId === s.id && o.status !== "draft" && o.status !== "cancelled");
      return {
        id: s.id,
        name: s.name,
        orders: orders.length,
        bought: round2(orders.reduce((sum, o) => sum + purchaseTotalBase(o), 0)),
        paid: round2(
          db.payments
            .filter((p) => p.partyType === "supplier" && p.partyId === s.id && p.direction === "out")
            .reduce((sum, p) => sum + paymentBase(p), 0),
        ),
        owed: supplierBalance(s.id, db.purchaseOrders, db.payments),
      };
    })
    .filter((s) => Math.abs(s.owed) > 0.005)
    .sort((a, b) => b.owed - a.owed);

  return (
    <DebtsClient
      customers={agingByCustomer(db).map((r) => ({ ...r, phone: phone.get(r.partyId) ?? "" }))}
      suppliers={suppliers}
      start={side === "suppliers" ? "suppliers" : "customers"}
      forms={moneyForms(db)}
    />
  );
}
