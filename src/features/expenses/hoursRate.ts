/** Hours × hourly rate on an expense: the server's amount (round half up, 2 decimals), worked out the same way in the browser (unit-tested). */
import { centsToAmount, formatCurrency, toCents } from "@/lib/format";

/** hours: 0.01 – 9,999.99, max 2 decimals. */
export const MAX_HOURS_HUNDREDTHS = 999_999;

/**
 * Hours typed in the form ("1.75", "2", ".5") as hundredths of an hour (175), or null when empty or not a number with
 * at most 2 decimals. Range is checked by the schema.
 */
export function hoursToHundredths(value: string | null | undefined): number | null {
  const text = (value ?? "").trim();
  if (!/^\d*(\.\d{0,2})?$/.test(text) || text === "" || text === ".") return null;
  const [whole, frac = ""] = text.split(".");
  return Number(whole || "0") * 100 + Number(frac.padEnd(2, "0"));
}

/** Hundredths -> "1.75" (always 2 decimals, like the API). */
export function formatHours(hundredths: number): string {
  return `${Math.floor(hundredths / 100)}.${String(hundredths % 100).padStart(2, "0")}`;
}

/** round(hours × rate, 2), half up, in integer cents (BigInt, so large rates stay exact). */
export function hoursRateCents(hoursHundredths: number, rateCents: number): number {
  const product = BigInt(hoursHundredths) * BigInt(rateCents);
  return Number((product + 50n) / 100n);
}

/** The amount in cents for the form's hours and rate, or null unless both are filled with valid values above 0. */
export function computedAmountCents(hours: string | null | undefined, rate: number | "" | string | null | undefined): number | null {
  const h = hoursToHundredths(hours);
  const r = rate === "" || rate === null || rate === undefined ? NaN : toCents(rate);
  if (h === null || h <= 0 || !Number.isFinite(r) || r <= 0) return null;
  return hoursRateCents(h, r);
}

/** "1.75 h × $30.00 = $52.50", or null unless both are filled. */
export function hoursRateLine(hours: string | null | undefined, rate: number | "" | string | null | undefined): string | null {
  const cents = computedAmountCents(hours, rate);
  if (cents === null) return null;
  return `${formatHours(hoursToHundredths(hours)!)} h × ${formatCurrency(rate === "" || rate == null ? 0 : rate)} = ${formatCurrency(centsToAmount(cents))}`;
}
