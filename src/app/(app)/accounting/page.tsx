import { snapshot } from "@/lib/data/repository";
import { requireAccess } from "@/lib/auth/server";
import { cashBalances, cashLines } from "@/lib/cash";
import { moneyForms } from "@/lib/money-forms";
import { CashClient } from "./cash-client";

export default async function CashPage() {
  await requireAccess("finance", "view");
  const db = await snapshot();
  const lines = cashLines(db).reverse();
  const shown = new Set(lines.map((l) => l.id));
  return (
    <CashClient
      balances={cashBalances(db)}
      lines={lines}
      payments={db.payments.filter((p) => shown.has(p.id))}
      expenses={db.expenses.filter((e) => shown.has(e.id))}
      forms={moneyForms(db)}
    />
  );
}
