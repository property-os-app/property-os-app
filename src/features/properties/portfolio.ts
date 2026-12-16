/** The Owner's portfolio numbers on the Properties page, from GET /properties and GET /leases. Integer cents, no React. */
import { toCents } from "@/lib/format";
import { monthlyRentCents } from "@/features/leases/depositCap";
import { isNotStarted } from "@/features/leases/leaseEnd";
import type { Lease } from "@/types/lease";
import type { Property } from "@/types/property";

export interface PortfolioTotals {
  propertyCount: number;
  withoutPrice: number;
  /** null when no property has a price. */
  purchaseCents: number | null;
  /** One month of rent of every ACTIVE lease that has started (a weekly rent counts as 52 ÷ 12 weeks). */
  monthlyCents: number;
  yearlyCents: number;
  /** Yearly rent ÷ purchase price in %, 1 decimal, over the `yieldCount` properties with a price above $0; null without any. */
  grossYield: number | null;
  yieldCount: number;
}

/** One lease's month of rent in cents: 0 unless it is ACTIVE and has started. The one rule for every "Monthly rent" total. */
export function startedRentCents(lease: Lease, today?: string): number {
  if (lease.status !== "ACTIVE" || isNotStarted(lease, today)) return 0;
  return monthlyRentCents(toCents(lease.rent), lease.paymentFrequency);
}

/** `startedRentCents` of every lease, added up: the Leases page's and the Owner's "Monthly rent" card. */
export function totalStartedRentCents(leases: Lease[], today?: string): number {
  return leases.reduce((sum, l) => sum + startedRentCents(l, today), 0);
}

export function portfolioTotals(properties: Property[], leases: Lease[], today?: string): PortfolioTotals {
  const priced = properties.filter((p) => p.purchasePrice !== null);
  // A $0.00 price is a price, but nothing can be divided by it.
  const paidFor = priced.filter((p) => toCents(p.purchasePrice) > 0);
  const paidForIds = new Set(paidFor.map((p) => p.id));

  const monthlyCents = totalStartedRentCents(leases, today);
  const paidForMonthly = totalStartedRentCents(leases.filter((l) => paidForIds.has(l.unit.property.id)), today);

  const purchaseCents = priced.reduce((sum, p) => sum + toCents(p.purchasePrice), 0);
  return {
    propertyCount: properties.length,
    withoutPrice: properties.length - priced.length,
    purchaseCents: priced.length > 0 ? purchaseCents : null,
    monthlyCents,
    yearlyCents: monthlyCents * 12,
    // purchaseCents is also the paid-for total: the others add $0.
    grossYield: paidFor.length > 0 ? Math.round((paidForMonthly * 12 * 1000) / purchaseCents) / 10 : null,
    yieldCount: paidFor.length,
  };
}
