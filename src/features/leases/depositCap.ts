/**
 * The New York deposit cap, checked in the lease form before saving (rules.md, Leases, Warnings). The server's `warnings`
 * (TOTAL_DEPOSIT_EXCEEDS_RENT) stay the source of truth; this only warns early. Money in integer cents, never floats.
 */
import { centsToAmount, formatCurrency, toCents } from "@/lib/format";
import type { PaymentFrequency } from "@/types/lease";

/** Rent payments per year for each frequency. */
const PER_YEAR: Record<PaymentFrequency, number> = { WEEKLY: 52, BIWEEKLY: 26, MONTHLY: 12, QUARTERLY: 4 };

/** "NY" or "New York", trimmed, any case. */
export function isNewYork(state: string | null | undefined): boolean {
  const s = (state ?? "").trim().toLowerCase();
  return s === "ny" || s === "new york";
}

/** One month of rent in cents: rent × payments per year ÷ 12, rounded half up (MONTHLY = rent). */
export function monthlyRentCents(rentCents: number, frequency: PaymentFrequency): number {
  return Math.floor((rentCents * PER_YEAR[frequency] + 6) / 12);
}

export interface DepositCapInput {
  /** The property's state. */
  state: string | null | undefined;
  /** Form values: a number, or "" when empty. */
  rent: number | "";
  frequency: PaymentFrequency;
  deposit: number | "";
  petDeposit: number | "";
}

/**
 * The warning text when a New York lease's security + pet deposit is more than one month of rent, like the server's:
 * "Security + pet deposit ($1,500.00) is more than one month's rent ($1,200.00). New York caps total deposits at one month's rent."
 * null when it isn't New York, there's no rent, or the total is within the cap.
 */
export function depositCapWarning({ state, rent, frequency, deposit, petDeposit }: DepositCapInput): string | null {
  if (!isNewYork(state) || rent === "") return null;
  const total = (deposit === "" ? 0 : toCents(deposit)) + (petDeposit === "" ? 0 : toCents(petDeposit));
  const month = monthlyRentCents(toCents(rent), frequency);
  if (total <= month) return null;
  return `Security + pet deposit (${formatCurrency(centsToAmount(total))}) is more than one month's rent (${formatCurrency(centsToAmount(month))}). New York caps total deposits at one month's rent.`;
}
