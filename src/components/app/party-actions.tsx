"use client";

import { useLocale } from "@/lib/i18n/context";
import type { MoneyForms } from "@/lib/money-forms";
import { Button, LinkButton } from "@/components/ui/primitives";
import { IconMoneyIn, IconMoneyOut } from "@/components/ui/icons";
import { useMoneyWindows } from "@/components/app/money-windows";
import { useCan } from "@/components/app/member-context";

/** What can be done from a customer's or a supplier's page. The server checks each again. */
export function PartyActions({ which, id, forms }: { which: "customers" | "suppliers"; id: string; forms: MoneyForms }) {
  const { t } = useLocale();
  const customer = which === "customers";
  const canEdit = useCan(customer ? "customers" : "purchasing", "edit");
  const canDraft = useCan(customer ? "invoices" : "purchasing", customer ? "draft" : "edit");
  const canPay = useCan("finance", "edit");
  const { openPayment, windows } = useMoneyWindows(forms);

  return (
    <>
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
          onClick={() =>
            openPayment(null, {
              direction: customer ? "in" : "out",
              partyType: customer ? "customer" : "supplier",
              partyId: id,
            })
          }
        >
          {customer ? <IconMoneyIn size={18} /> : <IconMoneyOut size={18} />}
          {t(customer ? "debts.collect" : "purchase.pay")}
        </Button>
      )}
      {windows}
    </>
  );
}
