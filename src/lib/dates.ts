import type { ISODate } from "./data/types";
import { intlTag } from "./intl";

/**
 * Intl sprinkles bidi control marks (LRM / RLM / ALM) into Arabic date output.
 * Inside an RTL page those reorder a dd/mm/yyyy string into nonsense such as
 * "012025/12/". We isolate numbers ourselves through the `.num` class, so the
 * marks are redundant here — strip them.
 */
const BIDI_MARKS = /[‎‏؜]/g;

function stripBidi(value: string): string {
  return value.replace(BIDI_MARKS, "");
}

/**
 * The clock the company lives by. The server runs on UTC, where the day turns
 * three hours late: a payment written at 1 a.m. would land on yesterday.
 */
export const ZONE = "Asia/Damascus";

export function today(): ISODate {
  return dayOf(new Date());
}

/** The calendar day a moment falls on in Syria. */
export function dayOf(at: Date | string): ISODate {
  return new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date(at));
}

/** The time of day in Syria, as 14:05. */
export function timeOf(at: Date | string): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: ZONE, hour: "2-digit", minute: "2-digit" }).format(new Date(at));
}

export function nowISO(): string {
  return new Date().toISOString();
}

export function addDays(date: ISODate, days: number): ISODate {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Add whole calendar months, clamping to the last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(date: ISODate, months: number): ISODate {
  const [y, m, d] = date.split("-").map(Number);
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

export function daysBetween(from: ISODate, to: ISODate): number {
  const a = Date.parse(from + "T00:00:00Z");
  const b = Date.parse(to + "T00:00:00Z");
  return Math.round((b - a) / 86_400_000);
}

/** Days a date is past due relative to today. Negative means not yet due. */
export function daysOverdue(due: ISODate): number {
  return daysBetween(due, today());
}

export function startOfMonth(date: ISODate = today()): ISODate {
  return date.slice(0, 7) + "-01";
}

/** The first day of each of the last `n` months, oldest first. */
export function lastMonths(n: number, from: ISODate = today()): ISODate[] {
  const out: ISODate[] = [];
  const d = new Date(startOfMonth(from) + "T00:00:00Z");
  for (let i = n - 1; i >= 0; i--) {
    const m = new Date(d);
    m.setUTCMonth(m.getUTCMonth() - i);
    out.push(m.toISOString().slice(0, 10));
  }
  return out;
}

export function isInMonth(date: ISODate, monthStart: ISODate): boolean {
  return date.slice(0, 7) === monthStart.slice(0, 7);
}

/**
 * Gregorian calendar with Latin digits, even in Arabic. The business runs on
 * Gregorian dates, and tables align better without Arabic-Indic numerals.
 */
export function formatDate(date: ISODate | null | undefined, locale = "ar"): string {
  if (!date) return "—";
  return stripBidi(
    new Intl.DateTimeFormat(intlTag(locale), {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(date + "T00:00:00")),
  );
}

/** Day and month alone while the year is this one: the short date of a phone row. */
export function formatDateShort(date: ISODate | null | undefined, locale = "ar"): string {
  if (!date || date.slice(0, 4) !== today().slice(0, 4)) return formatDate(date, locale);
  return stripBidi(
    new Intl.DateTimeFormat(intlTag(locale), { month: "2-digit", day: "2-digit" }).format(new Date(date + "T00:00:00")),
  );
}

/** "السبت، 3 أكتوبر 2026" — for a page subtitle, never a table cell. */
export function formatDateLong(date: ISODate, locale = "ar"): string {
  return stripBidi(
    new Intl.DateTimeFormat(intlTag(locale), {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(new Date(date + "T00:00:00")),
  );
}

/** "أكتوبر" — where the year is already said beside it. */
export function formatMonthName(date: ISODate, locale = "ar"): string {
  return stripBidi(new Intl.DateTimeFormat(intlTag(locale), { month: "short" }).format(new Date(date + "T00:00:00")));
}

export function formatMonth(date: ISODate, locale = "ar"): string {
  return stripBidi(
    new Intl.DateTimeFormat(intlTag(locale), {
      month: "short",
      year: "2-digit",
    }).format(new Date(date + "T00:00:00")),
  );
}

/**
 * A month name alone, for a chart axis where the year is already obvious
 * from position. Arabic has no short month forms, so this is the full name;
 * the axis thins its ticks to make room.
 */
export function formatMonthTick(date: ISODate, locale = "ar"): string {
  return stripBidi(
    new Intl.DateTimeFormat(intlTag(locale), { month: "short" }).format(
      new Date(date + "T00:00:00"),
    ),
  );
}

export function formatDateTime(ts: string | null | undefined, locale = "ar"): string {
  if (!ts) return "—";
  return stripBidi(
    new Intl.DateTimeFormat(intlTag(locale), {
      dateStyle: "short",
      timeStyle: "short",
      timeZone: ZONE,
    }).format(new Date(ts)),
  );
}
