/** The Leases page's two sections (the current leases, then the Archive): which lease goes where, the filters and the search. No React. */
import { unitLabel } from "@/lib/labels";
import { isClosed } from "@/features/leases/stats";
import type { Lease } from "@/types/lease";

export type LeaseSectionKey = "current" | "archive";

export type StatusFilter = "all" | "active" | "expiring" | "draft" | "ended" | "terminated" | "cancelled";
export type LeaseFilters = { status: StatusFilter };

/**
 * Archive = ENDED and TERMINATED (cancelled and old leases have one of these). Current = DRAFT and ACTIVE: also an ACTIVE
 * lease that hasn't started, and one past its end date (it still bills until someone ends it).
 */
export function leaseSection(lease: Pick<Lease, "status">): LeaseSectionKey {
  return isClosed(lease) ? "archive" : "current";
}

/** The status filters, in order: Current's, then Archive's (there every lease is in exactly one besides "All"). */
export const statusFilters: { value: StatusFilter; label: string }[] = [
  { value: "all", label: "All statuses" },
  { value: "active", label: "Active" },
  { value: "expiring", label: "Expiring" },
  { value: "draft", label: "Draft" },
  { value: "ended", label: "Ended" },
  { value: "terminated", label: "Terminated" },
  { value: "cancelled", label: "Cancelled" },
];

/** Same rules as the lease badge: a cancelled lease counts as Cancelled only, whatever its status. */
export function matchStatus(l: Lease, status: StatusFilter): boolean {
  switch (status) {
    case "all":
      return true;
    case "active":
      return l.status === "ACTIVE";
    case "expiring":
      return l.status === "ACTIVE" && l.endingSoon;
    case "draft":
      return l.status === "DRAFT";
    case "ended":
      return l.status === "ENDED" && !l.cancelledOn;
    case "terminated":
      return l.status === "TERMINATED" && !l.cancelledOn;
    case "cancelled":
      return Boolean(l.cancelledOn);
  }
}

export const matchFilters = (l: Lease, f: LeaseFilters) => matchStatus(l, f.status);

/** The texts the search box looks in. */
export const leaseSearchText = (l: Lease) => [l.leaseNumber, l.unit.unitNumber, unitLabel(l.unit.unitNumber), ...l.tenants.map((t) => t.fullName)];
