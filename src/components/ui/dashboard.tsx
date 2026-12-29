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
  tone,
}: {
  href: string;
  label: string;
  icon: ReactNode;
  /** Colours the glyph, so each button is found by eye. */
  tone: WaitingTone;
}) {
  return (
    <Link
      href={href}
      className="flex flex-col items-center gap-2 py-3 rounded-btn text-2xs font-medium text-center lg:flex-row lg:gap-2.5 lg:h-11 lg:py-0 lg:px-4 lg:text-xs lg:border lg:border-line-strong/70 lg:shadow-card hover:bg-sunken active:bg-sunken transition-colors duration-[var(--dur-swift)]"
    >
      <span
        className={cn(
          "grid place-items-center size-12 rounded-btn lg:size-auto lg:bg-transparent",
          WAITING_TILE[tone],
        )}
      >
        {icon}
      </span>
      {label}
    </Link>
  );
}

export type WaitingTone = "danger" | "warn" | "success" | "info";

const WAITING_TILE: Record<WaitingTone, string> = {
  danger: "bg-danger-soft text-danger",
  warn: "bg-warn-soft text-warn",
  success: "bg-success-soft text-success",
  info: "bg-info-soft text-info",
};

/**
 * One thing that needs doing, told in full: what it is and how many, who or
 * what it concerns, why it matters now, and the button that opens exactly
 * those records.
 */
export function WaitingRow({
  icon,
  tone,
  n,
  label,
  names,
  detail,
  value,
  action,
  href,
}: {
  icon: ReactNode;
  tone: WaitingTone;
  n: number;
  label: string;
  /** Who or what is waiting, the most pressing first. */
  names: ReactNode;
  /** The reason it matters: how late, how many ran out. */
  detail?: string;
  /** The money at stake. */
  value?: string;
  action: string;
  href: string;
}) {
  return (
    <li className="flex items-start sm:items-center gap-3 py-3.5 hairline-b last:border-b-0">
      <span
        aria-hidden="true"
        className={cn("shrink-0 grid place-items-center size-11 rounded-btn", WAITING_TILE[tone])}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-6">
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-semibold">
            {label}
            <Num className="grid place-items-center min-w-6 h-6 px-1.5 rounded-full bg-sunken text-2xs text-muted">{n}</Num>
          </p>
          <p className="text-xs mt-0.5 sm:truncate">{names}</p>
          {detail && (
            <p className={cn("text-2xs mt-0.5", tone === "danger" ? "text-danger" : "text-muted")}>{detail}</p>
          )}
        </div>
        <div className="flex items-center justify-between gap-4 max-sm:mt-2.5">
          {value && <Num className="text-base font-semibold">{value}</Num>}
          <LinkButton href={href} size="sm" className="ms-auto min-w-24" aria-label={`${action}: ${label}`}>
            {action}
          </LinkButton>
        </div>
      </div>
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
