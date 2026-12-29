import Link from "next/link";
import { notFound } from "next/navigation";
import { snapshot } from "@/lib/data/repository";
import { getI18n } from "@/lib/i18n/server";
import { withNames } from "@/lib/i18n";
import { stageNames } from "@/lib/job-template";
import {
  customerBalance,
  invoiceTotalBase,
  isLive,
  paymentBase,
} from "@/lib/queries";
import { formatMoney } from "@/lib/money";
import { formatDate } from "@/lib/dates";
import { INVOICE_TONE, SERVICE_TONE, invoiceKey, serviceKey } from "@/lib/labels";
import { PageHeader, DetailRow, EmptyState } from "@/components/ui/page";
import { Badge, Card, CardHeader, Num } from "@/components/ui/primitives";
import type { MessageKey } from "@/lib/i18n";
import { requireAccess } from "@/lib/auth/server";
import { can, opensDocument } from "@/lib/permissions";
import { RecordHistory } from "@/components/app/record-history";
import { PartyActions } from "@/components/app/party-actions";
import { LedgerCard } from "@/components/app/ledger-card";
import { Figures, type Figure } from "@/components/app/figures";
import { buildStatement } from "@/lib/statement";
import { customerForms } from "@/lib/money-forms";
import { StatementCard } from "@/components/app/statement-card";
import { warrantyState } from "@/lib/warranty";
import { today } from "@/lib/dates";
import { localName } from "@/lib/labels";

export default async function CustomerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const member = await requireAccess("customers", "view");
  const { id } = await params;
  const { locale, t: words } = await getI18n();
  const db = await snapshot();
  const t = withNames(words, stageNames(db.settings.jobCard));

  const customer = db.customers.find((c) => c.id === id);
  if (!customer) notFound();

  const currency = db.settings.baseCurrency;
  const money = (n: number) => formatMoney(n, currency, locale);

  const invoices = db.salesInvoices
    .filter((i) => i.customerId === id && opensDocument({ id: member.user.id, role: member.role }, i))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const drafts = invoices.filter((i) => i.status === "draft");
  const jobs = db.serviceJobs
    .filter((j) => j.customerId === id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  const payments = db.payments
    .filter((p) => p.partyType === "customer" && p.partyId === id)
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const machines = db.units
    .filter((u) => u.customerId === id)
    .sort((a, b) => ((a.soldAt ?? "") < (b.soldAt ?? "") ? 1 : -1))
    .map((unit) => {
      const item = db.items.find((i) => i.id === unit.itemId);
      return {
        unit,
        name: item ? localName(item, locale) : "—",
        jobs: db.serviceJobs.filter((j) => j.unitId === unit.id).length,
        invoiceNumber: db.salesInvoices.find((i) => i.id === unit.invoiceId)?.number ?? "",
      };
    });

  // The page is for everyone who may see customers; the money on it follows
  // the areas it comes from. A technician sees the company and its machines,
  // not what it owes.
  const seeInvoices = can(member.role, "invoices", "own");
  const seeMoney = can(member.role, "finance", "view");

  const shown = seeMoney ? drafts : invoices;

  const balance = customerBalance(id, db.salesInvoices, db.payments);
  const billed = invoices.filter(isLive).reduce((s, i) => s + invoiceTotalBase(i), 0);
  const received = payments.reduce((s, p) => s + paymentBase(p), 0);
  const overLimit = customer.creditLimit > 0 && balance > customer.creditLimit;

  const figures: Figure[] = [
    ...(seeMoney
      ? [
          {
            label: t("ledger.owesUs"),
            value: money(balance),
            tone: balance > 0.005 ? ("bad" as const) : undefined,
            note:
              customer.creditLimit > 0 ? (
                <span className={overLimit ? "text-danger" : undefined}>
                  {t("label.creditLimit")} <Num>{money(customer.creditLimit)}</Num>
                </span>
              ) : undefined,
          },
        ]
      : []),
    ...(can(member.role, "invoices", "view") ? [{ label: t("ledger.soldAll"), value: money(billed) }] : []),
    ...(seeMoney ? [{ label: t("ledger.paidAll"), value: money(received) }] : []),
  ];

  return (
    <>
      <PageHeader
        title={customer.name}
        back={{ href: "/customers", label: t("nav.customers") }}
        subtitle={`${customer.code} · ${t(`kind.${customer.kind}` as MessageKey)}`}
        actions={
          <PartyActions which="customers" id={customer.id} forms={customerForms(db, member.role, customer.id)} />
        }
      />

      {figures.length > 0 && <Figures items={figures} />}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="grid gap-4 h-fit lg:order-last">
        {seeMoney && <StatementCard customerId={customer.id} />}
        <Card>
          <CardHeader title={t("label.company")} />
          <div className="px-3 py-1 divide-y divide-line">
            {customer.contactPerson && (
            <DetailRow label={t("label.contactPerson")}>
              {customer.contactPerson}
            </DetailRow>
            )}
            {customer.phone && (
            <DetailRow label={t("label.phone")}>
              <Num>{customer.phone}</Num>
            </DetailRow>
            )}
            {customer.email && (
            <DetailRow label={t("label.email")}>
              <span dir="ltr">{customer.email}</span>
            </DetailRow>
            )}
            {customer.city && (
            <DetailRow label={t("label.city")}>{customer.city}</DetailRow>
            )}
            {customer.address && (
            <DetailRow label={t("label.address")}>{customer.address}</DetailRow>
            )}
            {customer.taxNumber && (
            <DetailRow label={t("label.taxNumber")}>
              <Num>{customer.taxNumber}</Num>
            </DetailRow>
            )}
            <DetailRow label={t("label.status")}>
              <Badge tone={customer.active ? "success" : "muted"}>
                {t(customer.active ? "label.active" : "label.inactive")}
              </Badge>
            </DetailRow>
          </div>
          {customer.notes && (
            <div className="px-3 py-2 hairline-t">
              <p className="text-2xs text-muted leading-relaxed">{customer.notes}</p>
            </div>
          )}
        </Card>
        </div>

        <div className="lg:col-span-2 min-w-0 flex flex-col gap-4">
          {seeMoney && (
            <LedgerCard
              statement={buildStatement(db, customer.id, null, "9999-12-31")}
              which="customers"
              base={currency}
              locale={locale}
            />
          )}

          {/* The account above already lists them, except the drafts. */}
          {seeInvoices && (!seeMoney || drafts.length > 0) && (
          <Card>
            <CardHeader title={t(seeMoney ? "ledger.drafts" : "nav.invoices")} />
            {shown.length === 0 ? (
              <EmptyState compact title={t("empty.invoices")} />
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
                    {shown.slice(0, 20).map((inv) => (
                      <tr key={inv.id} className="hairline-b last:border-b-0">
                        <td className="h-10 px-3">
                          <Link href={`/invoices/${inv.id}`} className="num hover:text-accent">
                            {inv.number}
                          </Link>
                        </td>
                        <td className="h-10 px-3 text-muted">
                          <Num className="text-2xs">{formatDate(inv.date, locale)}</Num>
                        </td>
                        <td className="h-10 px-3">
                          <Badge tone={INVOICE_TONE[inv.status]}>
                            {t(invoiceKey(inv.status))}
                          </Badge>
                        </td>
                        <td className="h-10 px-3 text-end rtl:text-start">
                          <Num>{money(invoiceTotalBase(inv))}</Num>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          )}

          <Card>
            <CardHeader title={t("nav.service")} meta={String(jobs.length)} />
            {jobs.length === 0 ? (
              <EmptyState compact title={t("empty.service")} />
            ) : (
              <table className="w-full text-xs">
                <tbody>
                  {jobs.slice(0, 10).map((job) => (
                    <tr key={job.id} className="hairline-b last:border-b-0">
                      <td className="h-10 px-3 w-28">
                        <Link href={`/service/${job.id}`} className="num hover:text-accent">
                          {job.number}
                        </Link>
                      </td>
                      <td className="h-10 px-3 truncate max-w-0">{job.machineLabel || "—"}</td>
                      <td className="h-10 px-3 text-muted w-24">
                        <Num className="text-2xs">{formatDate(job.date, locale)}</Num>
                      </td>
                      <td className="h-10 px-3 text-end rtl:text-start w-32">
                        <Badge tone={SERVICE_TONE[job.status]}>{t(serviceKey(job.status))}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>

        </div>
      </div>
      {machines.length > 0 && (
        <Card className="my-4">
          <CardHeader title={t("serial.machines")} meta={String(machines.length)} />
          <div className="divide-y divide-line">
            {machines.map(({ unit, name, jobs: jobCount, invoiceNumber }) => {
              const state = warrantyState(unit, today());
              return (
                <div key={unit.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-xs">
                  <span className="font-medium">{name}</span>
                  <Num className="text-muted">{unit.serialNo}</Num>
                  <span className="text-2xs text-muted">
                    {t("serial.soldOn")} <Num>{formatDate(unit.soldAt, locale)}</Num>
                    {invoiceNumber && <> · <Num>{invoiceNumber}</Num></>}
                  </span>
                  <span className="ms-auto flex items-center gap-2">
                    {jobCount > 0 && <span className="text-2xs text-muted"><Num>{jobCount}</Num> {t("nav.service")}</span>}
                    <Badge tone={state === "active" ? "success" : "muted"}>
                      {state === "none"
                        ? t("serial.noWarranty")
                        : `${t(state === "active" ? "serial.inWarranty" : "serial.expired")} · ${formatDate(unit.warrantyEnd, locale)}`}
                    </Badge>
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      <RecordHistory collection="customers" id={id} area="customers" />

    </>
  );
}
