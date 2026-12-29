import Link from "next/link";
import type { CurrencyCode } from "@/lib/data/types";
import type { Statement } from "@/lib/statement";
import { translatorFor, type Locale, type MessageKey } from "@/lib/i18n";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { Card, CardHeader, Num } from "@/components/ui/primitives";
import { EmptyState } from "@/components/ui/page";

const SHOWN = 25;

/** The account with a customer or a supplier, newest first: each document, each payment, and what was left after it. */
export function LedgerCard({
  statement,
  which,
  base,
  locale,
}: {
  statement: Statement;
  which: "customers" | "suppliers";
  base: CurrencyCode;
  locale: Locale;
}) {
  const t = translatorFor(locale);
  const money = (n: number) => (n ? formatMoney(n, base, locale) : "");
  const rows = statement.rows.slice(-SHOWN).reverse();
  const home = which === "customers" ? "/invoices" : "/purchases";

  return (
    <Card>
      <CardHeader title={t("ledger.title")} />
      {rows.length === 0 ? (
        <EmptyState compact title={t("ledger.empty")} />
      ) : (
        <table className="w-full text-xs">
          <thead>
            <tr className="hairline-b text-2xs text-muted">
              <th className="h-10 px-4 text-start font-medium">{t("statement.document")}</th>
              <th className="h-10 px-3 text-start font-medium w-28 max-sm:hidden">{t("label.date")}</th>
              <th className="h-10 px-3 text-end font-medium w-32">{t(which === "customers" ? "ledger.invoiced" : "ledger.bought")}</th>
              <th className="h-10 px-3 text-end font-medium w-32">{t("ledger.paid")}</th>
              <th className="h-10 px-4 text-end font-medium w-32 max-sm:hidden">{t("ledger.left")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="hairline-b last:border-b-0">
                <td className="h-12 px-4">
                  {r.kind === "invoice" ? (
                    <Link href={`${home}/${r.id}`} className="font-medium hover:text-accent max-md:min-h-11 inline-flex items-center">
                      <Num>{r.ref}</Num>
                    </Link>
                  ) : (
                    <>
                      {t("statement.payment")}
                      {r.method && <span className="text-muted"> {t(`method.${r.method}` as MessageKey)}</span>}
                      {r.ref && (
                        <span className="ms-2">
                          <Num className="text-2xs text-faint">{r.ref}</Num>
                        </span>
                      )}
                    </>
                  )}
                  <span className="block sm:hidden text-2xs text-muted">
                    <Num>{formatDate(r.date, locale)}</Num>
                  </span>
                </td>
                <td className="h-12 px-3 text-muted max-sm:hidden">
                  <Num className="text-2xs">{formatDate(r.date, locale)}</Num>
                </td>
                <td className="h-12 px-3 text-end">
                  <Num>{money(r.debit)}</Num>
                </td>
                <td className="h-12 px-3 text-end">
                  <Num className="text-success">{money(r.credit)}</Num>
                </td>
                <td className="h-12 px-4 text-end max-sm:hidden">
                  <Num className="font-semibold">{formatMoney(r.balance, base, locale)}</Num>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}
