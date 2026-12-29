import type { ReactNode } from "react";
import Link from "next/link";
import type { CurrencyCode } from "@/lib/data/types";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";
import { LinkButton, Num } from "./primitives";

/** A quiet heading over unboxed content. The home page is made of these. */
export function HomeSection({
  title,
  href,
  linkLabel,
  action,
  children,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0">
      <div className="flex items-center justify-between gap-3 min-h-11">
        <h2 className="text-xs font-semibold text-muted">{title}</h2>
        {href && (
          <Link
            href={href}
            className="text-2xs text-muted hover:text-ink h-11 inline-flex items-center px-1"
          >
            {linkLabel}
          </Link>
        )}
        {action}
      </div>
      {children}
    </section>
  );
}

/**
 * Something recorded many times a day: a glyph over one word on a phone, a
 * button in a row on a desktop.
 */
export function QuickAction({
  href,
  label,
  icon,
}: {
  href: string;
  label: string;
  icon: ReactNode;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center gap-2 py-3 rounded-sm text-2xs font-medium text-center lg:flex-row lg:gap-2.5 lg:h-11 lg:py-0 lg:px-4 lg:text-xs lg:border lg:border-line-strong hover:bg-sunken active:bg-sunken transition-colors duration-[var(--dur-swift)]"
    >
      {icon}
      {label}
    </Link>
  );
}

/** How many of something are waiting, and the button that opens exactly those. */
export function WaitingRow({
  n,
  label,
  action,
  href,
  tone,
}: {
  n: number;
  label: string;
  action: string;
  href: string;
  tone: "danger" | "warn" | "ink";
}) {
  return (
    <li className="flex items-center gap-3 min-h-14 py-1.5 hairline-b">
      <Num
        className={cn(
          "w-8 shrink-0 text-center text-xl font-semibold",
          tone === "danger" ? "text-danger" : tone === "warn" ? "text-warn" : "text-ink",
        )}
      >
        {n}
      </Num>
      <span className="flex-1 min-w-0 text-xs">{label}</span>
      <LinkButton href={href} size="sm" aria-label={`${action}: ${label}`}>
        {action}
      </LinkButton>
    </li>
  );
}

/** One line of a short list of figures. */
export function FigureRow({
  label,
  value,
  meta,
  delta,
  tone,
}: {
  label: string;
  value: string;
  meta?: string;
  delta?: number;
  tone?: "danger" | "warn";
}) {
  return (
    <div className="flex items-center justify-between gap-4 min-h-12 py-2 hairline-b">
      <span className="min-w-0 text-xs">
        <span className="block truncate">{label}</span>
        {meta && (
          <span className="block text-2xs text-muted">
            {typeof delta === "number" && (
              <Num className={cn("font-semibold me-1.5", delta < 0 ? "text-danger" : "text-success")}>
                {delta < 0 ? "▼" : "▲"} {Math.abs(delta).toFixed(1)}%
              </Num>
            )}
            {meta}
          </span>
        )}
      </span>
      <Num
        className={cn(
          "shrink-0 text-base font-semibold",
          tone === "danger" ? "text-danger" : tone === "warn" ? "text-warn" : "",
        )}
      >
        {value}
      </Num>
    </div>
  );
}

/**
 * A row of period links that set `?period=` — state lives in the URL, not in
 * component state, so refresh, sharing and Back/Forward all land on the same
 * view. A plain Segmented can't do this: it needs a client `onChange`, and
 * this toggle is read by a server component.
 */
export function PeriodToggle<T extends string>({
  options,
  value,
  param,
  ariaLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  param: string;
  ariaLabel?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex items-center gap-1 no-print"
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Link
            key={o.value}
            href={active ? "?" : `?${param}=${o.value}`}
            role="tab"
            aria-selected={active}
            scroll={false}
            className={cn(
              "h-11 md:h-9 px-3 grid place-items-center rounded-sm text-2xs font-medium transition-colors duration-[var(--dur-swift)]",
              active ? "bg-sunken text-ink font-semibold" : "text-muted hover:text-ink",
            )}
          >
            {o.label}
          </Link>
        );
      })}
    </div>
  );
}

/** A ranked list: label and exact value on one line, a thin accent track beneath. */
export function RankedList({
  points,
  currency,
  locale,
}: {
  points: { label: string; value: number }[];
  currency: CurrencyCode;
  locale: string;
}) {
  const format = (n: number) => formatMoney(n, currency, locale);
  const max = Math.max(...points.map((p) => p.value), 1);

  return (
    <ol className="flex flex-col gap-4">
      {points.map((p, i) => (
        <li key={p.label + i}>
          <div className="flex items-baseline justify-between gap-3 mb-1.5">
            <span className="text-xs text-ink truncate min-w-0">
              <span className="me-2"><Num className="text-faint">{i + 1}</Num></span>
              {p.label}
            </span>
            <Num className="text-xs font-semibold text-ink shrink-0">{format(p.value)}</Num>
          </div>
          <div className="h-1 bg-sunken rounded-full overflow-hidden">
            <div
              className="h-full bg-accent rounded-full"
              style={{ width: `${Math.max((p.value / max) * 100, 1.5)}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
