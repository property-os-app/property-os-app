/** Adjust amount checks (no React, unit-testable). Rules: API.md POST /leases/:id/charges/:chargeId/adjust. */
import { formatCurrency, toCents } from "@/lib/format";

export const MAX_ADJUST_REASON = 300;
const MAX_AMOUNT_CENTS = 999_999_999_999;

/** The checks before sending (the API's 400 / 409 stay the backup). */
export function adjustErrors(current: string, amount: number | "", reason: string): { amount?: string; reason?: string } {
  const errors: { amount?: string; reason?: string } = {};
  const cents = amount === "" ? 0 : toCents(amount);
  if (cents <= 0) errors.amount = "Enter an amount above $0.00.";
  else if (cents > MAX_AMOUNT_CENTS) errors.amount = "At most $9,999,999,999.99.";
  else if (cents === toCents(current)) errors.amount = `The charge is already ${formatCurrency(current)}: enter a different amount.`;
  const trimmed = reason.trim();
  if (!trimmed) errors.reason = "Enter a reason.";
  else if (trimmed.length > MAX_ADJUST_REASON) errors.reason = `Keep the reason under ${MAX_ADJUST_REASON} characters.`;
  return errors;
}
