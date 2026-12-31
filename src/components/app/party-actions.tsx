"use client";

import { useLocale } from "@/lib/i18n/context";
import type { MoneyForms } from "@/lib/money-forms";
import { Button, LinkButton } from "@/components/ui/primitives";
import { IconMoneyIn, IconMoneyOut } from "@/components/ui/icons";
import { useMoneyWindows } from "@/components/app/money-windows";
import { cn } from "@/lib/cn";
import { useCan } from "@/components/app/member-context";

/** What can be done from a customer's or a supplier's page. The server checks each again. */
export function PartyActions({ which, id, forms }: { which: "customers" | "suppliers"; id: string; forms: MoneyForms }) {
  const { t } = useLocale();
  const customer = which === "customers";
  const canEdit = useCan(customer ? "customers" : "purchasing", "edit");
  const canDraft = useCan(customer ? "invoices" : "purchasing", customer ? "draft" : "edit");
  const canPay = useCan("finance", "edit");
  const { openPayment, windows } = useMoneyWindows(forms);

  // On a phone they sit in an even grid with the payment first; an odd one takes the whole line.
  const count = [canEdit, canDraft && customer, canDraft, canPay].filter(Boolean).length;

  return (
    <div data-fill className="grid grid-cols-2 gap-2 w-full sm:flex sm:flex-wrap sm:w-auto lg:justify-end">
      {canEdit && <LinkButton href={`/${which}?open=${id}`}>{t("action.edit")}</LinkButton>}
      {canDraft && customer && <LinkButton href={`/quotes/new?customer=${id}`}>{t("quote.new")}</LinkButton>}
      {canDraft && (
        <LinkButton href={customer ? `/invoices/new?customer=${id}` : `/purchases/new?supplier=${id}`}>
          {t(customer ? "page.invoices.new" : "page.purchases.new")}
        </LinkButton>
      )}
      {canPay && (
        <Button
          variant="primary"
          className={cn("max-sm:order-first", count % 2 === 1 && "max-sm:col-span-2")}
          onClick={() =>
            openPayment(null, {
              direction: customer ? "in" : "out",
              partyType: customer ? "customer" : "supplier",
              partyId: id,
            })
          }
        >
          {customer ? <IconMoneyIn size={16} /> : <IconMoneyOut size={16} />}
          {t(customer ? "debts.collect" : "purchase.pay")}
        </Button>
      )}
      {windows}
    </div>
  );
}
