"use client";

import { useId, useState } from "react";
import type { CurrencyCode } from "@/lib/data/types";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/cn";

export interface TrendPoint {
  /** Full label for the tooltip and the accessible name — "سبتمبر 26". */
  label: string;
  /** Short axis tick — the month name alone. Falls back to `label`. */
  tick?: string;
  value: number;
  meta?: string;
  /** Draws this bar in the accent instead of the pale tint. */
  highlight?: boolean;
}

/**
 * A vertical bar chart: most months sit in a pale accent tint and the ones
 * worth noticing — the current month, the peak — are drawn solid so the shape
 * reads before the numbers do.
 *
 * Charts stay left-to-right even in Arabic, same reasoning as `LineChart`:
 * mirroring a time axis makes it harder to compare against a printed report.
 *
 * Split into its own client file because the hover state needs `useState`;
 * everything else in `ui/dashboard.tsx` renders on the server.
 */
export function TrendBars({
  points,
  height = 200,
  currency,
  locale,
}: {
  points: TrendPoint[];
  height?: number;
  currency: CurrencyCode;
  locale: string;
}) {
  const money = (n: number) => formatMoney(n, currency, locale);
  const [hover, setHover] = useState<number | null>(null);
  const id = useId();

  const max = Math.max(...points.map((p) => p.value), 1);
  const dense = points.length > 8;

  return (
    <div dir="ltr" className="select-none">
      <div
        className="relative flex items-end gap-1 sm:gap-2 border-b border-line"
        style={{ height }}
        onMouseLeave={() => setHover(null)}
      >
        {points.map((p, i) => {
          const pct = p.value > 0 ? Math.max((p.value / max) * 100, 2) : 0;
          const isActive = hover === i;
          const solid = p.highlight || isActive;
          // Keep the tooltip inside the card at both ends of the axis.
          const anchor =
            i < 2 ? "start-0" : i > points.length - 3 ? "end-0" : "start-1/2 -translate-x-1/2";
          return (
            <button
              key={id + p.label + i}
              type="button"
              aria-label={`${p.label}: ${money(p.value)}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="relative flex-1 h-full flex items-end group cursor-default focus-visible:outline-offset-2"
            >
              <span
                className={cn(
                  "w-full rounded-t-xs transition-colors duration-[var(--dur-swift)]",
                  solid ? "bg-accent" : "bg-accent-line/60 group-hover:bg-accent-line",
                )}
                style={{ height: `${pct}%` }}
              />
              {isActive && (
                <div className={cn("absolute z-10 bottom-full mb-2 pointer-events-none", anchor)}>
                  <div
                    dir={locale === "ar" ? "rtl" : "ltr"}
                    className="bg-ink text-white rounded-sm shadow-pop px-3 py-2 whitespace-nowrap text-start"
                  >
                    <div className="text-2xs opacity-75">{p.label}</div>
                    <div className="text-xs font-semibold num">{money(p.value)}</div>
                    {p.meta && <div className="text-2xs opacity-75">{p.meta}</div>}
                  </div>
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="flex gap-1 sm:gap-2 mt-2.5">
        {points.map((p, i) => (
          <span
            key={p.label + i}
            className={cn(
              // Labels may spill into their neighbours' slots: on a phone
              // those neighbours are hidden, and a clipped "سبتمبر" reads
              // worse than an overlapping one never would.
              "flex-1 min-w-0 flex justify-center text-2xs whitespace-nowrap",
              hover === i || p.highlight ? "text-ink font-semibold" : "text-faint",
              // Twelve Arabic month names do not fit a phone: label every
              // third, counting from the newest so the current month keeps its.
              dense && (points.length - 1 - i) % 3 !== 0 && "invisible md:visible",
            )}
          >
            {p.tick ?? p.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * This month's sales as they add up day by day, over last month's. One look
 * says whether the month is ahead or behind, which two totals cannot.
 *
 * Left to right in Arabic too, like the other charts.
 */
export function MonthRace({
  current,
  previous,
  currency,
  locale,
  labels,
}: {
  /** Running totals, one per day so far. */
  current: number[];
  /** Running totals for the whole of last month. */
  previous: number[];
  currency: CurrencyCode;
  locale: string;
  labels: { current: string; previous: string; day: string };
}) {
  const money = (n: number) => formatMoney(n, currency, locale);
  const [day, setDay] = useState<number | null>(null);

  const days = Math.max(current.length, previous.length, 2);
  const max = Math.max(...current, ...previous, 1);
  // Percentages of the box, so the text can stay HTML at its real size.
  const x = (i: number) => (i / (days - 1)) * 100;
  const y = (v: number) => 96 - (v / max) * 90;
  const path = (values: number[]) =>
    values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(2)} ${y(v).toFixed(2)}`).join("");

  const last = current.length - 1;
  const at = day ?? last;
  const now = current[at];
  const before = previous[Math.min(at, previous.length - 1)] ?? 0;

  return (
    <div>
      <div
        dir="ltr"
        className="relative h-32 touch-pan-y"
        role="img"
        aria-label={`${labels.current}: ${money(current[last] ?? 0)}. ${labels.previous}: ${money(previous[Math.min(last, previous.length - 1)] ?? 0)}`}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const i = Math.round(((e.clientX - box.left) / box.width) * (days - 1));
          setDay(Math.min(days - 1, Math.max(0, i)));
        }}
        onPointerLeave={() => setDay(null)}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <path d="M0 96H100" className="stroke-line" vectorEffect="non-scaling-stroke" />
          {last > 0 && <path d={`${path(current)}L${x(last)} 96L0 96Z`} className="fill-accent-soft/60" />}
          <path
            d={path(previous)}
            fill="none"
            className="stroke-faint"
            strokeWidth={1.5}
            strokeDasharray="4 4"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d={path(current)}
            fill="none"
            className="stroke-accent"
            strokeWidth={2.25}
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
          {day !== null && (
            <path d={`M${x(day)} 0V96`} className="stroke-line-strong" vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        {now !== undefined && (
          <span
            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-surface"
            style={{ left: `${x(at)}%`, top: `${y(now)}%` }}
          />
        )}
      </div>
      {/* The legend is also the readout for the day under the pointer. */}
      <dl className="mt-3 grid gap-1 text-2xs">
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="w-4 border-t-2 border-accent" />
          <dt className="flex-1 text-muted">{labels.current}</dt>
          <dd className="num font-semibold">{now === undefined ? "—" : money(now)}</dd>
        </div>
        <div className="flex items-center gap-2">
          <span aria-hidden="true" className="w-4 border-t-2 border-dashed border-faint" />
          <dt className="flex-1 text-muted">{labels.previous}</dt>
          <dd className="num font-semibold">{money(before)}</dd>
        </div>
        <p className="text-faint">{labels.day.replace("{n}", String(at + 1))}</p>
      </dl>
    </div>
  );
}
