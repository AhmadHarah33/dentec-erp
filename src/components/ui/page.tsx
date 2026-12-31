import type { ComponentType, ReactNode, SVGProps } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { Badge, Dot, Num, type Tone } from "./primitives";
import { IconChevronStart } from "./icons";

type IconType = ComponentType<SVGProps<SVGSVGElement> & { size?: number }>;

/**
 * Title, one muted sentence that says how things stand, then the page's
 * actions on their own line. The wordmark sits at the end of the first line on
 * a desktop, so that line stays clear.
 *
 * A record's page passes `back` (its list, by name) and its status as `badge`.
 * There the first line is the way back, which leaves the whole title line free
 * to carry the actions on a desktop.
 */
export function PageHeader({
  title,
  subtitle,
  badge,
  back,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  badge?: ReactNode;
  back?: { href: string; label: string };
  actions?: ReactNode;
}) {
  return (
    <header className="mb-4 lg:mb-5 sideways:mb-1.5">
      {back && (
        <Link
          href={back.href}
          className="no-print flex w-fit items-center gap-1 h-9 -mt-2 lg:-mt-1 text-2xs text-muted hover:text-ink transition-colors"
        >
          <IconChevronStart size={16} className="rtl:rotate-180" />
          {back.label}
        </Link>
      )}
      <div className={cn(back && "flex flex-wrap items-center justify-between gap-x-4 gap-y-3 lg:flex-nowrap lg:items-start lg:gap-x-8")}>
        <div className={cn("min-w-0", !back && "lg:pe-48 sideways:flex sideways:items-baseline sideways:gap-3")}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-lg font-bold text-balance">
              <bdi>{title}</bdi>
            </h1>
            {badge}
          </div>
          {subtitle && <div className="text-xs text-muted mt-0.5">{subtitle}</div>}
        </div>
        {actions && (
          <div
            className={cn(
              "flex flex-wrap items-center gap-2 no-print max-sm:has-[[data-fill]]:w-full",
              back ? "lg:mt-1.5 lg:shrink-0 lg:justify-end" : "mt-4",
            )}
          >
            {actions}
          </div>
        )}
      </div>
    </header>
  );
}

/**
 * A figure on a soft tile: label, number, and at most one line under it. The
 * number is always ink; whether it is a problem is said by `chip`, a status
 * dot in the tile's tone.
 */
export function StatTile({
  label,
  value,
  meta,
  delta,
  tone = "neutral",
  chip,
  href,
}: {
  label: string;
  value: string;
  meta?: string;
  delta?: number;
  tone?: Tone;
  /** Short verdict — "needs a look", "overdue". Omit when there is nothing to say. */
  chip?: string;
  /** Makes the whole tile a link to the page that resolves it. */
  href?: string;
}) {
  const hasDelta = typeof delta === "number" && Number.isFinite(delta);

  const body = (
    <>
      <span className="text-2xs text-muted leading-snug line-clamp-2">{label}</span>
      {/* self-start: an LTR-isolated number stretched to the tile's width
          would align to the physical left in Arabic. */}
      <Num className="self-start text-xl sm:text-2xl font-bold text-ink">{value}</Num>
      {(chip || hasDelta || meta) && (
        <div className="flex flex-wrap items-center gap-x-2.5 text-2xs text-muted">
          {chip && <Dot tone={tone === "neutral" ? "muted" : tone}>{chip}</Dot>}
          {hasDelta && (
            <Num
              className={cn(
                "font-semibold",
                delta! > 0 ? "text-success" : delta! < 0 ? "text-danger" : "text-faint",
              )}
            >
              {delta! > 0 ? "▲ " : delta! < 0 ? "▼ " : ""}
              {Math.abs(delta!).toFixed(1)}%
            </Num>
          )}
          {meta && <span className="min-w-0">{meta}</span>}
        </div>
      )}
    </>
  );

  const shell = cn(
    "flex flex-col gap-1 min-w-0 rounded-lg bg-sunken px-4 py-3.5",
    "transition-colors duration-[var(--dur-swift)]",
    href && "hover:bg-press",
  );

  return href ? (
    <Link href={href} className={shell}>
      {body}
    </Link>
  ) : (
    <div className={shell}>{body}</div>
  );
}

/**
 * A card whose body is a short list of things to act on, with a link to the
 * full page at the foot. The dashboard is built out of these: each one is a
 * queue you can empty, not a report you have to read.
 */
export function ListCard({
  title,
  count,
  tone = "neutral",
  icon: CardIcon,
  href,
  viewAllLabel,
  emptyTitle,
  children,
}: {
  title: string;
  /** How many are waiting in total — may be more than the rows shown. */
  count?: number;
  tone?: Tone;
  icon?: IconType;
  /** The page that lists all of them. */
  href?: string;
  viewAllLabel?: string;
  emptyTitle?: string;
  children?: ReactNode;
}) {
  const isEmpty = !children || (Array.isArray(children) && children.length === 0);

  return (
    <div className="border border-line bg-surface rounded-lg shadow-card flex flex-col min-w-0">
      <div className="flex items-center gap-2.5 px-4 sm:px-5 h-12 hairline-b shrink-0">
        {CardIcon && <CardIcon size={16} className="text-faint shrink-0" aria-hidden="true" />}
        <h2 className="text-sm font-semibold truncate flex-1">{title}</h2>
        {typeof count === "number" && count > 0 && (
          <Badge tone={tone === "neutral" ? "muted" : tone}>
            <Num>{count}</Num>
          </Badge>
        )}
      </div>

      <div className="flex-1">
        {isEmpty ? (
          <EmptyState compact title={emptyTitle ?? ""} />
        ) : (
          <ul className="divide-y divide-line">{children}</ul>
        )}
      </div>

      {href && !isEmpty && (
        <Link
          href={href}
          className="hairline-t h-11 flex items-center px-4 sm:px-5 text-2xs font-semibold text-accent hover:bg-sunken transition-colors rounded-b-lg"
        >
          {viewAllLabel}
        </Link>
      )}
    </div>
  );
}

/**
 * One actionable row inside a ListCard: what it is, why it needs you, and how
 * much. The whole row is the hit target — 48px, comfortably over the minimum.
 */
export function ListRow({
  href,
  title,
  subtitle,
  value,
  valueTone = "neutral",
  badge,
}: {
  href: string;
  title: string;
  subtitle?: string;
  value?: string;
  valueTone?: "neutral" | "danger" | "warn" | "success";
  badge?: ReactNode;
}) {
  const valueColor =
    valueTone === "danger"
      ? "text-danger"
      : valueTone === "warn"
        ? "text-warn"
        : valueTone === "success"
          ? "text-success"
          : "text-ink";

  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-3 px-4 min-h-14 py-2 hover:bg-sunken active:bg-sunken transition-colors duration-[var(--dur-swift)]"
      >
        <div className="min-w-0 flex-1">
          <div className="text-xs font-medium truncate">
            <span className="[unicode-bidi:plaintext]">{title}</span>
          </div>
          {subtitle && <div className="text-2xs text-faint truncate">{subtitle}</div>}
        </div>
        {badge}
        {value && (
          <Num className={cn("text-xs font-semibold shrink-0", valueColor)}>{value}</Num>
        )}
      </Link>
    </li>
  );
}

export function EmptyState({
  title,
  hint,
  action,
  compact,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center gap-2",
        compact ? "py-10" : "py-20",
      )}
    >
      <p className="text-xs font-medium text-muted">{title}</p>
      {hint && <p className="text-2xs text-faint max-w-72 leading-relaxed">{hint}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

/** A loose strip of controls above a report. Lists use `ListToolbar`. */
export function Toolbar({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2 mb-4 no-print">{children}</div>
  );
}

/** A labelled read-only value, used across the detail pages. */
export function DetailRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2 text-xs">
      <span className="text-muted shrink-0">{label}</span>
      <span className="text-ink text-end min-w-0 truncate">
        {/* Inline isolate: see the matching note in DataTable. */}
        <span className="[unicode-bidi:plaintext]">{children}</span>
      </span>
    </div>
  );
}
