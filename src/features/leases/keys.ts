import type { LeaseStatus } from "@/types/lease";

/** `tenantId`: leases the tenant is on, as primary or co-tenant. `historical`: true = only old leases, false = none of them, undefined = all. */
export type LeaseListParams = { propertyId?: string; unitId?: string; tenantId?: string; status?: LeaseStatus; historical?: boolean };

/** TanStack Query keys for leases. Invalidating `all` refreshes lists, details and tag suggestions. */
export const leaseKeys = {
  all: ["leases"] as const,
  /** Prefix of every list query. */
  lists: ["leases", "list"] as const,
  list: (params: LeaseListParams) => ["leases", "list", params] as const,
  detail: (id: string) => ["leases", "detail", id] as const,
  /** GET /leases/:id/ledger. Under ["leases"], so every lease refresh also refreshes ledgers. */
  ledger: (id: string) => ["leases", "ledger", id] as const,
  /** GET /leases/:id/payments/:paymentId/refunds. Under ["leases"], so money refreshes reach it. */
  refunds: (leaseId: string, paymentId: string) => ["leases", "refunds", leaseId, paymentId] as const,
  tagSuggestions: ["leases", "tag-suggestions"] as const,
};

/** Prefix of the Rent Roll queries (src/features/rent-roll). Lease, charge and payment changes invalidate it. */
export const rentRollPrefix = ["rent-roll"] as const;
