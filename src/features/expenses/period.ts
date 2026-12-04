/**
 * The Expenses period: a calendar year (the default), a month, or a custom From / To range, kept in the URL
 * (?period=month&month=2026-11, ?year=2025, ?period=custom&from=…&to=…). Pure string math on "YYYY-MM-DD" (unit-tested).
 */
import { centsToAmount, formatDate, formatShortDate, parseDateOnly, toCents } from "@/lib/format";

export type PeriodKind = "year" | "month" | "custom";
export const PERIOD_KINDS: PeriodKind[] = ["year", "month", "custom"];

/** The period's URL values. `year` / `month` "" mean the current one (left out of the URL). from / to only count for "custom". */
export interface PeriodFilters {
  period: PeriodKind;
  year: string;
  month: string;
  from: string;
  to: string;
}

export interface DateRange {
  from: string;
  to: string;
}

/** The API's lowest year. */
export const MIN_YEAR = 2000;

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad2 = (n: number) => String(n).padStart(2, "0");
const isMonthText = (v: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(v);

/** Index of a "YYYY-MM" month (year × 12 + month − 1), for comparing and shifting. */
const monthIndex = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
const monthOfIndex = (i: number) => `${Math.floor(i / 12)}-${pad2((i % 12) + 1)}`;

/** Days in a month (leap years counted). */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** ?year=: 4 digits from 2000 to this year (`today` is the local "YYYY-MM-DD"). */
export function isValidYear(value: string, today: string): boolean {
  return /^\d{4}$/.test(value) && Number(value) >= MIN_YEAR && Number(value) <= Number(today.slice(0, 4));
}

/** ?month=: "YYYY-MM" from Jan 2000 to this month. */
export function isValidMonth(value: string, today: string): boolean {
  return isMonthText(value) && Number(value.slice(0, 4)) >= MIN_YEAR && monthIndex(value) <= monthIndex(today.slice(0, 7));
}

/** The year shown: ?year= when valid, else this year. */
export function periodYear(f: Pick<PeriodFilters, "year">, today: string): number {
  return isValidYear(f.year, today) ? Number(f.year) : Number(today.slice(0, 4));
}

/** The month shown ("YYYY-MM"): ?month= when valid, else this month. */
export function periodMonth(f: Pick<PeriodFilters, "month">, today: string): string {
  return isValidMonth(f.month, today) ? f.month : today.slice(0, 7);
}

/** A custom range with both dates valid, in order (swapped when reversed); null otherwise. */
export function customRange(f: Pick<PeriodFilters, "from" | "to">): DateRange | null {
  if (!parseDateOnly(f.from) || !parseDateOnly(f.to)) return null;
  return f.from <= f.to ? { from: f.from, to: f.to } : { from: f.to, to: f.from };
}

/** The kind actually shown: "custom" only with a valid range (else the year). */
export function shownKind(f: PeriodFilters): PeriodKind {
  return f.period === "custom" && !customRange(f) ? "year" : f.period;
}

/** From / to sent to the API: the whole year (Jan 1 – Dec 31), the whole month, or the custom range. */
export function periodRange(f: PeriodFilters, today: string): DateRange {
  const kind = shownKind(f);
  if (kind === "custom") return customRange(f)!;
  if (kind === "month") {
    const m = periodMonth(f, today);
    return { from: `${m}-01`, to: `${m}-${pad2(daysInMonth(Number(m.slice(0, 4)), Number(m.slice(5, 7))))}` };
  }
  const y = periodYear(f, today);
  return { from: `${y}-01-01`, to: `${y}-12-31` };
}

/** "Oct 1 – Nov 28, 2026", or "Dec 1, 2025 – Jan 31, 2026" across years. */
export function rangeText(range: DateRange): string {
  const sameYear = range.from.slice(0, 4) === range.to.slice(0, 4);
  return `${sameYear ? formatShortDate(range.from) : formatDate(range.from)} – ${formatDate(range.to)}`;
}

/** The picker's label and the page's wording: "2026", "Nov 2026" or the custom range. */
export function periodLabel(f: PeriodFilters, today: string): string {
  const kind = shownKind(f);
  if (kind === "custom") return rangeText(customRange(f)!);
  if (kind === "month") {
    const m = periodMonth(f, today);
    return `${SHORT_MONTHS[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
  }
  return String(periodYear(f, today));
}

/** True when the year / month shown is the current one (never for a custom range). */
export function isCurrentPeriod(f: PeriodFilters, today: string): boolean {
  const kind = shownKind(f);
  if (kind === "custom") return false;
  return kind === "month" ? periodMonth(f, today) === today.slice(0, 7) : periodYear(f, today) === Number(today.slice(0, 4));
}

/** Whether ‹ / › can move: not before Jan 2000, not past the current year / month, never for a custom range. */
export function canShift(f: PeriodFilters, step: -1 | 1, today: string): boolean {
  const kind = shownKind(f);
  if (kind === "custom") return false;
  if (kind === "month") {
    const i = monthIndex(periodMonth(f, today)) + step;
    return i >= MIN_YEAR * 12 && i <= monthIndex(today.slice(0, 7));
  }
  const y = periodYear(f, today) + step;
  return y >= MIN_YEAR && y <= Number(today.slice(0, 4));
}

/** The URL values one year / month earlier or later. The current one is written as "" (left out of the URL). */
export function shiftPeriod(f: PeriodFilters, step: -1 | 1, today: string): Partial<PeriodFilters> {
  if (shownKind(f) === "month") {
    const next = monthOfIndex(monthIndex(periodMonth(f, today)) + step);
    return { month: next === today.slice(0, 7) ? "" : next };
  }
  const next = periodYear(f, today) + step;
  return { year: next === Number(today.slice(0, 4)) ? "" : String(next) };
}

/** Back to the current month / year (the middle button). */
export function currentPeriod(f: PeriodFilters): Partial<PeriodFilters> {
  return shownKind(f) === "month" ? { month: "" } : { year: "" };
}

/**
 * Month | Year, like the Rent Roll: to Year → the month's (or the custom range's end) year; to Month → this month in
 * the current year, else January of that year. Clears the custom dates.
 */
export function switchPeriod(f: PeriodFilters, to: "month" | "year", today: string): PeriodFilters {
  const kind = shownKind(f);
  const year = kind === "custom" ? Number(customRange(f)!.to.slice(0, 4)) : kind === "month" ? Number(periodMonth(f, today).slice(0, 4)) : periodYear(f, today);
  const thisYear = Number(today.slice(0, 4));
  const clamped = Math.min(Math.max(year, MIN_YEAR), thisYear);
  if (to === "year") return { period: "year", year: clamped === thisYear ? "" : String(clamped), month: "", from: "", to: "" };
  return { period: "month", year: "", month: clamped === thisYear ? "" : `${clamped}-01`, from: "", to: "" };
}

/** A custom range (in order). */
export function setCustom(range: DateRange): PeriodFilters {
  const r = customRange(range)!;
  return { period: "custom", year: "", month: "", from: r.from, to: r.to };
}

/** Calendar months from..to, both counted (Jan 1 – Oct 28 = 10), like the summary's averageMonthly. 0 when invalid. */
export function monthsInRange(range: DateRange): number {
  const a = parseDateOnly(range.from);
  const b = parseDateOnly(range.to);
  if (!a || !b) return 0;
  return Math.max(0, (b.y - a.y) * 12 + (b.m - a.m) + 1);
}

/**
 * The months the average is spread over. A period that runs past today counts only up to today (this month as one),
 * so the average isn't understated: this year on Mar 15 = 3 months "so far". A past period counts all its months.
 */
export function averageMonths(range: DateRange, today: string): { months: number; soFar: boolean } {
  if (range.to > today && range.from <= today) return { months: monthsInRange({ from: range.from, to: today }), soFar: true };
  return { months: monthsInRange(range), soFar: false };
}

/** total ÷ months in integer cents (rounded to the cent), as a money number. null when there are no months or the total is invalid. */
export function averagePerMonth(total: string, months: number): number | null {
  const cents = toCents(total);
  if (!months || Number.isNaN(cents)) return null;
  return centsToAmount(Math.round(cents / months));
}
