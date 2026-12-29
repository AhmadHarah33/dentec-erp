"use client";

/**
 * The sales page. The lists are ported from Dashboardblocks
 * (dashboardblocks.com) schedule-03.
 *
 * MIT License, Copyright (c) 2025 dashboardblocks
 */

import Link from "next/link";
import { useState } from "react";
import type { CurrencyCode } from "@/lib/data/types";
import { useLocale } from "@/lib/i18n/context";
import { formatDate } from "@/lib/dates";
import { formatMoney, formatMoneyWhole, formatNumber } from "@/lib/money";
import { countedPhrase } from "@/lib/plural";
import { QUOTE_TONE, quoteKey } from "@/lib/labels";
import type { QuoteState } from "@/lib/quotes";
import { found } from "@/lib/sales";
import type { StockHealth } from "@/lib/stock";
import { cn } from "@/lib/cn";
import { ListToolbar } from "@/components/ui/list-toolbar";
import { EmptyState } from "@/components/ui/page";
import { Badge, LinkButton, Num } from "@/components/ui/primitives";
import { IconPhone } from "@/components/ui/icons";
import { AllGood, Panel, PANEL_LINK } from "./manager-dashboard";

export interface StockRow {
  id: string;
  name: string;
  sku: string;
  price: number;
  qty: number;
  health: StockHealth;
  coming: { qty: number; inDays: number } | null;
  href: string;
  /** What the search looks in, already folded. */
  words: string;
}

const HEALTH = { ok: "text-success", low: "text-warn", out: "text-danger" } as const;
const SHOWN = 6;
const MATCHES = 12;

export function StockPanel({ rows, currency }: { rows: StockRow[]; currency: CurrencyCode }) {
  const { t, locale } = useLocale();
  const [query, setQuery] = useState("");
  const searching = query.trim() !== "";
  const list = searching ? rows.filter((r) => found(r.words, query)).slice(0, MATCHES) : rows.slice(0, SHOWN);
  const n = (v: number) => formatNumber(v, locale, 0);

  const when = (days: number) => {
    const d = countedPhrase(locale, "day", Math.abs(days));
    if (days === 0) return t("tech.arrivesToday");
    return days < 0 ? t("tech.arrivesLate", { d }) : t("tech.arrivesIn", { d });
  };

  return (
    <Panel
      title={t("sell.stock")}
      hint={t("sell.stockHint")}
      action={
        <Link href="/inventory" className={PANEL_LINK}>
          {t("dash.viewAll")}
        </Link>
      }
    >
      <div className="pt-4">
        <ListToolbar query={query} onQuery={setQuery} />
      </div>
      <div aria-live="polite">
        {list.length === 0 ? (
          <EmptyState compact title={t("empty.noResults")} />
        ) : (
          <ul className="-mb-2">
            {list.map((r) => (
              <li key={r.id} className="hairline-b last:border-b-0">
                <Link
                  href={r.href}
                  className="flex items-center gap-4 min-h-16 py-2.5 hover:bg-sunken active:bg-sunken transition-colors"
                >
                  <span className="flex-1 min-w-0">
                    <span className="block text-xs font-medium">
                      <bdi>{r.name}</bdi>
                    </span>
                    <Num className="text-2xs text-muted">{r.sku}</Num>
                  </span>
                  <span className="shrink-0 max-w-[55%] flex flex-col items-end text-end">
                    {r.price > 0 ? (
                      <Num className="text-xs font-semibold">{formatMoney(r.price, currency, locale)}</Num>
                    ) : (
                      <span className="text-2xs text-muted">{t("sell.noPrice")}</span>
                    )}
                    <span className={cn("text-2xs font-semibold", HEALTH[r.health])}>
                      {r.qty > 0 ? t("sell.inStock", { n: n(r.qty) }) : t("sell.out")}
                    </span>
                    {r.coming && (
                      <span className="text-2xs text-muted">
                        {t("sell.coming", { n: n(r.coming.qty), when: when(r.coming.inDays) })}
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Panel>
  );
}

export interface QuoteLine {
  id: string;
  number: string;
  customer: string;
  total: number;
  state: QuoteState;
  daysLeft: number;
}

export function QuotesPanel({ rows, count, currency }: { rows: QuoteLine[]; count: number; currency: CurrencyCode }) {
  const { t, locale } = useLocale();
  const ends = (n: number) => {
    const d = countedPhrase(locale, "day", Math.abs(n));
    return n === 0 ? t("quote.endsToday") : n > 0 ? t("quote.endsIn", { d }) : t("quote.endedAgo", { d });
  };
  return (
    <Panel
      title={t("quote.open")}
      hint={t("quote.openHint")}
      action={
        <Link href="/quotes" className={PANEL_LINK}>
          {t("dash.viewAll")} {count > rows.length && <Num className="ms-1">{count}</Num>}
        </Link>
      }
    >
      {rows.length === 0 ? (
        <AllGood title={t("quote.openNone")} />
      ) : (
        <ul className="-mb-2">
          {rows.map((r) => (
            <li key={r.id} className="hairline-b last:border-b-0">
              <Link
                href={`/quotes/${r.id}`}
                className="flex items-center gap-4 min-h-16 py-2.5 hover:bg-sunken active:bg-sunken transition-colors"
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-medium">
                    <bdi>{r.customer}</bdi>
                  </span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <Num className="text-2xs text-muted">{r.number}</Num>
                    {r.state !== "sent" && <Badge tone={QUOTE_TONE[r.state]}>{t(quoteKey(r.state))}</Badge>}
                  </span>
                </span>
                <span className="shrink-0 flex flex-col items-end">
                  <Num className="text-xs font-semibold">{formatMoneyWhole(r.total, currency, locale)}</Num>
                  <span className={cn("text-2xs", r.daysLeft <= 2 ? "font-semibold text-warn" : "text-muted")}>
                    {ends(r.daysLeft)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export interface DraftRow {
  id: string;
  number: string;
  customer: string;
  total: number;
  days: number;
}

export function DraftsPanel({ rows, count, currency }: { rows: DraftRow[]; count: number; currency: CurrencyCode }) {
  const { t, locale } = useLocale();
  return (
    <Panel
      title={t("sell.drafts")}
      hint={t("sell.draftsHint")}
      action={
        count > rows.length && (
          <Link href="/invoices?status=draft" className={PANEL_LINK}>
            {t("dash.viewAll")} <Num className="ms-1">{count}</Num>
          </Link>
        )
      }
    >
      {rows.length === 0 ? (
        <AllGood title={t("sell.draftsNone")} />
      ) : (
        <ul className="-mb-2">
          {rows.map((r) => (
            <li key={r.id} className="hairline-b last:border-b-0">
              <Link
                href={`/invoices/${r.id}`}
                className="flex items-center gap-4 min-h-16 py-2.5 hover:bg-sunken active:bg-sunken transition-colors"
              >
                <span className="flex-1 min-w-0">
                  <span className="block text-xs font-medium">
                    <bdi>{r.customer}</bdi>
                  </span>
                  <Num className="text-2xs text-muted">{r.number}</Num>
                </span>
                <span className="shrink-0 flex flex-col items-end">
                  <Num className="text-xs font-semibold">{formatMoneyWhole(r.total, currency, locale)}</Num>
                  <span className="text-2xs text-muted">
                    {r.days <= 0
                      ? t("sell.draftToday")
                      : t("sell.draftAgo", { d: countedPhrase(locale, "day", r.days) })}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export interface QuietRow {
  id: string;
  name: string;
  phone: string;
  last: string | null;
  overdue: number;
}

export function QuietPanel({
  rows,
  count,
  after,
  currency,
}: {
  rows: QuietRow[];
  count: number;
  /** Days without a purchase before a customer is listed. */
  after: number;
  currency: CurrencyCode;
}) {
  const { t, locale } = useLocale();
  return (
    <Panel
      title={t("sell.quiet")}
      hint={t("sell.quietHint", { d: countedPhrase(locale, "day", after) })}
      action={
        count > rows.length && (
          <Link href="/customers" className={PANEL_LINK}>
            {t("dash.viewAll")}
          </Link>
        )
      }
    >
      {rows.length === 0 ? (
        <AllGood title={t("sell.quietNone")} />
      ) : (
        <ul className="-mb-2">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 hairline-b last:border-b-0">
              <Link
                href={`/customers/${r.id}`}
                className="flex-1 min-w-0 min-h-16 py-2.5 flex flex-col justify-center hover:bg-sunken active:bg-sunken transition-colors"
              >
                <span className="text-xs font-medium">
                  <bdi>{r.name}</bdi>
                </span>
                <span className="text-2xs text-muted">
                  {r.last ? (
                    <>
                      {t("sell.lastBuy")} <Num>{formatDate(r.last, locale)}</Num>
                    </>
                  ) : (
                    t("sell.neverBought")
                  )}
                </span>
                {r.overdue > 0 && (
                  <span className="text-2xs font-semibold text-danger">
                    {t("sell.owesLate")} <Num>{formatMoneyWhole(r.overdue, currency, locale)}</Num>
                  </span>
                )}
              </Link>
              {r.phone && (
                <LinkButton
                  size="sm"
                  href={`tel:${r.phone.replace(/[^+\d]/g, "")}`}
                  aria-label={t("tech.callName", { name: r.name })}
                  className="shrink-0 max-md:h-11"
                >
                  <IconPhone size={16} />
                  {t("tech.call")}
                </LinkButton>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
