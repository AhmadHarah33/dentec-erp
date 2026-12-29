import { snapshot } from "@/lib/data/repository";
import { requireAccess } from "@/lib/auth/server";
import { currenciesOf, usedCurrencies } from "@/lib/money-forms";
import { AccountingHeader } from "../header";
import { RatesForm } from "@/components/app/rates-form";

export default async function RatesPage() {
  await requireAccess("finance", "view");
  const db = await snapshot();
  // A currency with money or documents in it can be re-rated but not taken off the list.
  const used = usedCurrencies(db);
  return (
    <>
      <AccountingHeader title="rates.title" subtitle="rates.subtitle" />
      <RatesForm currencies={currenciesOf(db)} used={used} />
    </>
  );
}
