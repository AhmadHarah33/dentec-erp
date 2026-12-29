import Link from "next/link";
import { notFound } from "next/navigation";
import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import {
  supplierBalance,
  purchaseTotalBase,
  paymentBase,
} from "@/lib/queries";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { PURCHASE_TONE, purchaseKey } from "@/lib/labels";
import { PageHeader, DetailRow, EmptyState } from "@/components/ui/page";
import { Badge, Card, CardHeader, Num } from "@/components/ui/primitives";
import type { MessageKey } from "@/lib/i18n";
import { requireAccess } from "@/lib/auth/server";
import { PartyActions } from "@/components/app/party-actions";
import { LedgerCard } from "@/components/app/ledger-card";
import { Figures } from "@/components/app/figures";
import { buildSupplierStatement } from "@/lib/statement";
import { supplierForms } from "@/lib/money-forms";
import { can } from "@/lib/permissions";
import { RecordHistory } from "@/components/app/record-history";

export default async function SupplierPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const member = await requireAccess("purchasing", "view");
  const { id } = await params;
  const { locale, t } = await getI18n();
  const db = await snapshot();

  const supplier = db.suppliers.find((s) => s.id === id);
  if (!supplier) notFound();

  const currency = db.settings.baseCurrency;
  const money = (n: number) => formatMoney(n, currency, locale);

  const orders = db.purchaseOrders
    .filter((o) => o.supplierId === id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const payments = db.payments
    .filter((p) => p.partyType === "supplier" && p.partyId === id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const balance = supplierBalance(id, db.purchaseOrders, db.payments);
  const totalPurchased = orders
    .filter((o) => o.status !== "draft" && o.status !== "cancelled")
    .reduce((s, o) => s + purchaseTotalBase(o), 0);
  const totalPaid = payments
    .filter((p) => p.direction === "out")
    .reduce((s, p) => s + paymentBase(p), 0);

  const seeMoney = can(member.role, "finance", "view");

  return (
    <>
      <PageHeader
        title={supplier.name}
        back={{ href: "/suppliers", label: t("nav.suppliers") }}
        subtitle={`${supplier.code} · ${t(`kind.${supplier.kind}` as MessageKey)}`}
        actions={<PartyActions which="suppliers" id={supplier.id} forms={supplierForms(db, member.role, supplier.id)} />}
      />

      {seeMoney && (
        <Figures
          items={[
            { label: t("purchase.weOweThem"), value: money(balance), tone: balance > 0.005 ? "bad" : undefined },
            { label: t("ledger.boughtAll"), value: money(totalPurchased) },
            { label: t("ledger.wePaidAll"), value: money(totalPaid) },
          ]}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="h-fit lg:order-last">
          <CardHeader title={t("label.company")} />
          <div className="px-3 py-1 divide-y divide-line">
            {supplier.contactPerson && (
            <DetailRow label={t("label.contactPerson")}>
              {supplier.contactPerson}
            </DetailRow>
            )}
            {supplier.phone && (
            <DetailRow label={t("label.phone")}>
              <Num>{supplier.phone}</Num>
            </DetailRow>
            )}
            {supplier.email && (
            <DetailRow label={t("label.email")}>
              <span dir="ltr">{supplier.email}</span>
            </DetailRow>
            )}
            {supplier.city && (
            <DetailRow label={t("label.city")}>{supplier.city}</DetailRow>
            )}
            {supplier.address && (
            <DetailRow label={t("label.address")}>{supplier.address}</DetailRow>
            )}
            {supplier.taxNumber && (
            <DetailRow label={t("label.taxNumber")}>
              <Num>{supplier.taxNumber}</Num>
            </DetailRow>
            )}
            <DetailRow label={t("label.status")}>
              <Badge tone={supplier.active ? "success" : "muted"}>
                {t(supplier.active ? "label.active" : "label.inactive")}
              </Badge>
            </DetailRow>
          </div>
          {supplier.notes && (
            <div className="px-3 py-2 hairline-t">
              <p className="text-2xs text-muted leading-relaxed">{supplier.notes}</p>
            </div>
          )}
        </Card>

        <div className="lg:col-span-2 min-w-0 flex flex-col gap-4">
          {seeMoney && (
            <LedgerCard
              statement={buildSupplierStatement(db, supplier.id, null, "9999-12-31")}
              which="suppliers"
              base={currency}
              locale={locale}
            />
          )}

          <Card>
            <CardHeader title={t("nav.purchases")} />
            {orders.length === 0 ? (
              <EmptyState compact title={t("empty.purchases")} />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="hairline-b text-2xs text-muted">
                      <th className="h-10 px-3 text-start font-medium">{t("label.number")}</th>
                      <th className="h-10 px-3 text-start font-medium">{t("label.date")}</th>
                      <th className="h-10 px-3 text-start font-medium">{t("label.status")}</th>
                      <th className="h-10 px-3 text-end rtl:text-start font-medium">{t("label.total")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.slice(0, 20).map((order) => (
                      <tr key={order.id} className="hairline-b last:border-b-0">
                        <td className="h-10 px-3">
                          <Link href={`/purchases/${order.id}`} className="num hover:text-accent">
                            {order.number}
                          </Link>
                        </td>
                        <td className="h-10 px-3 text-muted">
                          <Num className="text-2xs">{formatDate(order.date, locale)}</Num>
                        </td>
                        <td className="h-10 px-3">
                          <Badge tone={PURCHASE_TONE[order.status]}>
                            {t(purchaseKey(order.status))}
                          </Badge>
                        </td>
                        <td className="h-10 px-3 text-end rtl:text-start">
                          <Num>{money(purchaseTotalBase(order))}</Num>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>
      <RecordHistory collection="suppliers" id={id} area="purchasing" />

    </>
  );
}
