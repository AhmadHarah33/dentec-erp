import Link from "next/link";
import type { CurrencyCode } from "@/lib/data/types";
import type { Statement } from "@/lib/statement";
import { translatorFor, type Locale, type MessageKey } from "@/lib/i18n";
import { formatDate, formatDateShort } from "@/lib/dates";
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
        <>
        {/* Five columns do not fit a phone: one amount per line, and what was left under it. */}
        <ul className="sm:hidden px-4 pb-1">
          {rows.map((r, i) => {
            const line = (
              <>
                <span className="flex-1 min-w-0">
                  <span className="block font-medium truncate">
                    {r.kind === "invoice" ? (
                      <Num>{r.ref}</Num>
                    ) : (
                      <>
                        {t("statement.payment")}
                        {r.method && ` ${t(`method.${r.method}` as MessageKey)}`}
                      </>
                    )}
                  </span>
                  <span className="flex gap-x-3 text-2xs text-muted">
                    <Num>{formatDateShort(r.date, locale)}</Num>
                    {r.kind !== "invoice" && r.ref && <Num className="truncate">{r.ref}</Num>}
                  </span>
                </span>
                <span className="shrink-0 flex flex-col items-end">
                  <Num className={r.credit ? "font-medium text-success" : "font-medium"}>
                    {r.credit ? `−${money(r.credit)}` : money(r.debit)}
                  </Num>
                  <span className="text-2xs text-muted">
                    {t("ledger.left")} <Num>{formatMoney(r.balance, base, locale)}</Num>
                  </span>
                </span>
              </>
            );
            const cls = "flex items-center gap-3 min-h-14 py-1.5 text-xs";
            return (
              <li key={i} className="hairline-b last:border-b-0">
                {r.kind === "invoice" ? (
                  <Link href={`${home}/${r.id}`} className={cls}>
                    {line}
                  </Link>
                ) : (
                  <div className={cls}>{line}</div>
                )}
              </li>
            );
          })}
        </ul>
        <table className="w-full text-xs max-sm:hidden">
          <thead>
            <tr className="hairline-b text-2xs text-muted">
              <th className="h-9 px-4 text-start font-medium">{t("statement.document")}</th>
              <th className="h-9 px-3 text-start font-medium w-28">{t("label.date")}</th>
              <th className="h-9 px-3 text-end font-medium w-32">{t(which === "customers" ? "ledger.invoiced" : "ledger.bought")}</th>
              <th className="h-9 px-3 text-end font-medium w-32">{t("ledger.paid")}</th>
              <th className="h-9 px-4 text-end font-medium w-32">{t("ledger.left")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="hairline-b last:border-b-0">
                <td className="h-11 px-4">
                  {r.kind === "invoice" ? (
                    <Link href={`${home}/${r.id}`} className="font-medium hover:text-accent">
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
                </td>
                <td className="h-11 px-3 text-muted">
                  <Num className="text-2xs">{formatDate(r.date, locale)}</Num>
                </td>
                <td className="h-11 px-3 text-end">
                  <Num>{money(r.debit)}</Num>
                </td>
                <td className="h-11 px-3 text-end">
                  <Num className="text-success">{money(r.credit)}</Num>
                </td>
                <td className="h-11 px-4 text-end">
                  <Num className="font-semibold">{formatMoney(r.balance, base, locale)}</Num>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </>
      )}
    </Card>
  );
}
