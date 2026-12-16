/** Numbers and labels the frontend computes for tenants from GET /tenants + GET /leases. Money math in integer cents. */
import { daysUntil, parseDateOnly, todayISO, toCents } from "@/lib/format";
import { compareNatural } from "@/lib/sort";
import { leaseEndDate } from "@/features/leases/leaseEnd";
import { dueState } from "@/features/leases/stats";
import type { Lease } from "@/types/lease";
import type { Tenant, TenantListItem } from "@/types/tenant";
import { contactMethodLabels, unitLabel } from "@/lib/labels";

/** True when the tenant is on the lease as a co-tenant (not the main tenant, who pays). The role belongs to the lease, not the person. */
export function isCoTenant(lease: Pick<Lease, "tenants"> | undefined, tenantId: string): boolean {
  return lease?.tenants.find((t) => t.id === tenantId)?.isPrimary === false;
}

/** One tenant with every visible lease they are on and their current lease. */
export interface TenantRow {
  tenant: TenantListItem;
  /** Leases whose tenants[] contains this tenant (only leases this user can see). */
  leases: Lease[];
  current?: Lease;
  /** A co-tenant on `current`: reference only, so never show money for this row. */
  coTenant: boolean;
  /**
   * The leases this row's money comes from: every ACTIVE lease where they are the main tenant, else their `current` lease
   * (an ended one can still be owed). [] for a co-tenant or without a lease. By property: the unit's lease only.
   */
  paying: Lease[];
}

/** The total balance of the row's `paying` leases in cents; null when there are none. */
export function balanceCents(row: Pick<TenantRow, "paying">): number | null {
  return row.paying.length === 0 ? null : row.paying.reduce((sum, l) => sum + toCents(l.balance), 0);
}

/** The lease the row's rent status comes from: an overdue one first, then one due today, else the first. */
export function rentLease(row: Pick<TenantRow, "paying">): Lease | undefined {
  const by = (status: RentStatus) => row.paying.find((l) => rentStatus(l) === status);
  return by("overdue") ?? by("today") ?? row.paying[0];
}

/** Lease status filter values. "active" includes expiring leases; "ended" is ENDED or TERMINATED. */
export type LeaseFilter = "all" | "active" | "expiring" | "draft" | "ended" | "none";

const byEndDate = (a: Lease, b: Lease) => (leaseEndDate(a) ?? "9999-12-31").localeCompare(leaseEndDate(b) ?? "9999-12-31");

/**
 * The tenant's current lease: the ACTIVE one (several: one where `tenantId` is the main tenant first, then the soonest endDate), else a DRAFT (the newest),
 * else the ENDED or TERMINATED one that ended last (`leaseEndDate`); a cancelled one only when there is nothing else.
 * `leases` must be newest first (as GET /leases returns them).
 */
export function currentLease(leases: Lease[], tenantId: string): Lease | undefined {
  const coLast = (l: Lease) => Number(isCoTenant(l, tenantId));
  const active = leases.filter((l) => l.status === "ACTIVE").sort((a, b) => coLast(a) - coLast(b) || byEndDate(a, b));
  if (active.length > 0) return active[0];
  const draft = leases.find((l) => l.status === "DRAFT");
  if (draft) return draft;
  const closed = leases.filter((l) => l.status === "ENDED" || l.status === "TERMINATED").sort(byEndDate);
  return closed.filter((l) => !l.cancelledOn).at(-1) ?? closed.at(-1);
}

/** Rows in the default order: balance highest first (co-tenants and no lease last), then name. */
export function buildTenantRows(tenants: TenantListItem[], leases: Lease[]): TenantRow[] {
  const byTenant = new Map<string, Lease[]>();
  for (const lease of leases) {
    for (const t of lease.tenants) byTenant.set(t.id, [...(byTenant.get(t.id) ?? []), lease]);
  }
  return tenants
    .map((tenant) => {
      const list = byTenant.get(tenant.id) ?? [];
      const current = currentLease(list, tenant.id);
      const coTenant = isCoTenant(current, tenant.id);
      const paying = !current || coTenant ? [] : current.status === "ACTIVE" ? list.filter((l) => l.status === "ACTIVE" && !isCoTenant(l, tenant.id)) : [current];
      return { tenant, leases: list, current, coTenant, paying };
    })
    .sort((a, b) => balanceRank(b) - balanceRank(a) || compareNatural(a.tenant.fullName, b.tenant.fullName));
}

function balanceRank(row: TenantRow): number {
  return balanceCents(row) ?? Number.NEGATIVE_INFINITY;
}

/** Which Lease status filter the row's current lease falls under ("active" rows that end soon are also "expiring"). */
export function matchesLeaseFilter(row: TenantRow, filter: LeaseFilter): boolean {
  const lease = row.current;
  switch (filter) {
    case "all":
      return true;
    case "none":
      return !lease;
    case "active":
      return lease?.status === "ACTIVE";
    case "expiring":
      return lease?.status === "ACTIVE" && lease.endingSoon;
    case "draft":
      return lease?.status === "DRAFT";
    case "ended":
      return lease?.status === "ENDED" || lease?.status === "TERMINATED";
  }
}

/** True when the tenant owes on any of their `paying` leases. Never a co-tenant. */
export function hasBalance(row: TenantRow): boolean {
  return row.paying.some((l) => toCents(l.balance) > 0);
}

/** The Lease status and Has balance filters of the tenants list. */
export type TenantFilters = { lease: LeaseFilter; balance: "any" | "owed" };

export const matchesTenantFilters = (row: TenantRow, f: TenantFilters): boolean => matchesLeaseFilter(row, f.lease) && (f.balance === "any" || hasBalance(row));

/** Rent status of an ACTIVE lease (backend rule, UTC today): overdue, due today, or up to date. null without an ACTIVE lease. */
export type RentStatus = "overdue" | "today" | "ok";

export function rentStatus(lease: Lease | undefined): RentStatus | null {
  if (lease?.status !== "ACTIVE") return null;
  const due = dueState(lease);
  return due.kind === "overdue" ? "overdue" : due.kind === "today" ? "today" : "ok";
}

/** "Unit 4B, Maple Court" for the current lease, or null. */
export function unitLine(lease: Lease | undefined): string | null {
  return lease ? `${unitLabel(lease.unit.unitNumber)}, ${lease.unit.property.name}` : null;
}

/** The unit line of a co-tenant's card: it has no lease badge, so a lease that isn't active says so ("Unit 4B, Maple Court · Ended"). */
export function coTenantUnitLine(lease: Lease | undefined): string {
  if (!lease) return "No lease";
  const state = lease.cancelledOn ? "Cancelled" : lease.status === "ACTIVE" ? null : lease.status === "DRAFT" ? "Draft" : "Ended";
  return [unitLine(lease), state].filter(Boolean).join(" · ");
}

/** Texts the search box looks in (null = the tenant has none): name, email, phone, unit number and property of the current lease. */
export function tenantSearchText(row: TenantRow): (string | null)[] {
  const { tenant, current } = row;
  return [
    tenant.fullName,
    tenant.email,
    tenant.phone,
    ...(current ? [current.unit.unitNumber, `${unitLabel(current.unit.unitNumber)}`, current.unit.property.name] : []),
  ];
}

/** "Email", or "Email (no email on file)" when the preferred way isn't there (the API allows it). */
export function preferredContactText(t: Pick<Tenant, "email" | "phone" | "preferredContactMethod">): string {
  const label = contactMethodLabels[t.preferredContactMethod];
  if (t.preferredContactMethod === "EMAIL") return t.email ? label : `${label} (no email on file)`;
  return t.phone ? label : `${label} (no phone on file)`;
}

/* ---------- KPIs ---------- */

/** Calendar quarter (1-4) and year of a "YYYY-MM-DD" date. */
function quarterOf(date: string): string {
  return `${date.slice(0, 4)}-Q${Math.floor((Number(date.slice(5, 7)) - 1) / 3) + 1}`;
}

/** Tenants whose moveInDate ("YYYY-MM-DD") is in the current calendar quarter (local date). */
export function movedInThisQuarter(rows: TenantRow[], today = todayISO()): number {
  const q = quarterOf(today);
  return rows.filter((r) => r.tenant.moveInDate && parseDateOnly(r.tenant.moveInDate) && quarterOf(r.tenant.moveInDate) === q).length;
}

/** Tenants on an ACTIVE lease (their current lease is ACTIVE). */
export function activeLeaseCount(rows: TenantRow[]): number {
  return rows.filter((r) => r.current?.status === "ACTIVE").length;
}

/** Main tenants who owe on any of their `paying` leases, and the total owed on those leases (each lease once; a credit on one never lowers it). */
export function outstanding(rows: TenantRow[]): { count: number; totalCents: number } {
  const owed = new Map(rows.flatMap((r) => r.paying.filter((l) => toCents(l.balance) > 0).map((l) => [l.id, toCents(l.balance)] as const)));
  return { count: rows.filter(hasBalance).length, totalCents: [...owed.values()].reduce((sum, c) => sum + c, 0) };
}

/** Tenants whose current lease is ENDED or TERMINATED (not an old or cancelled lease) and ended in the last 30 days (`leaseEndDate`, local calendar days). */
export function recentMoveOuts(rows: TenantRow[]): number {
  return rows.filter((r) => {
    const lease = r.current;
    // Old (history-only) leases are records of the past, and on a cancelled one nobody moved in: not move-outs.
    if ((lease?.status !== "ENDED" && lease?.status !== "TERMINATED") || lease.isHistorical || lease.cancelledOn) return false;
    const days = daysUntil(leaseEndDate(lease));
    return days !== null && days <= 0 && days >= -30;
  }).length;
}
