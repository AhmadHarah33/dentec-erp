import { snapshot } from "@/lib/data/repository";
import { requireAccess } from "@/lib/auth/server";
import { moneyForms } from "@/lib/money-forms";
import { ExpensesClient } from "./expenses-client";

export default async function ExpensesPage() {
  await requireAccess("finance", "view");
  const db = await snapshot();
  const people = new Map(db.users.map((u) => [u.id, u.name]));
  const rows = db.expenses
    .map((expense) => ({ expense, who: expense.spentById ? (people.get(expense.spentById) ?? "") : "" }))
    .sort((a, b) => b.expense.date.localeCompare(a.expense.date) || b.expense.createdAt.localeCompare(a.expense.createdAt));
  return <ExpensesClient rows={rows} forms={moneyForms(db)} />;
}
