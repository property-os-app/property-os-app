/** Property "Year built": optional, a whole year from 1600 to this year + 5 (UTC). Rules: rules.md / API.md (Properties). */

export const MIN_YEAR_BUILT = 1600;

/** The latest allowed year: this UTC year + 5. `today` is "YYYY-MM-DD" (todayUTC()). */
export function maxYearBuilt(today: string): number {
  return Number(today.slice(0, 4)) + 5;
}

/** The form message for the typed text, or null when it is fine ("" = not set). */
export function yearBuiltError(text: string, today: string): string | null {
  const v = text.trim();
  if (v === "") return null;
  const max = maxYearBuilt(today);
  if (!/^\d{4}$/.test(v) || Number(v) < MIN_YEAR_BUILT || Number(v) > max) return `Use a whole year from ${MIN_YEAR_BUILT} to ${max}.`;
  return null;
}

/** The typed text as the API value: a number, or null when empty. Call only after yearBuiltError gave null. */
export function yearBuiltValue(text: string): number | null {
  const v = text.trim();
  return v === "" ? null : Number(v);
}
