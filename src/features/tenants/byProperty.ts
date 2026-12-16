/** The By property view's data: properties, their units, the people on each ACTIVE lease, plus everyone with no current unit. */
import { formatCurrency, todayUTC } from "@/lib/format";
import { unitBedsBaths, unitLabel } from "@/lib/labels";
import { compareNatural } from "@/lib/sort";
import { isNotStarted, leaseEndDate } from "@/features/leases/leaseEnd";
import { isCoTenant, tenantSearchText, type TenantRow } from "@/features/tenants/stats";
import { floorAreaText } from "@/features/units/stats";
import type { Lease } from "@/types/lease";
import type { Property } from "@/types/property";
import type { Unit } from "@/types/unit";

/** The people on one ACTIVE lease: the main tenant and the co-tenants. Each row's `current` is this lease. */
export interface Household {
  lease: Lease;
  main?: TenantRow;
  coTenants: TenantRow[];
  /** The start date when the lease hasn't started yet, else null. */
  startsOn: string | null;
}

export interface UnitGroup {
  unit: Unit;
  /** [] = vacant (no ACTIVE lease). */
  households: Household[];
}

export interface PropertyGroup {
  property: Property;
  units: UnitGroup[];
}

export interface TenantsByPropertyData {
  properties: PropertyGroup[];
  /** Tenants on no ACTIVE lease this user can see. */
  noUnit: TenantRow[];
}

const householdRows = (h: Household): TenantRow[] => (h.main ? [h.main, ...h.coTenants] : h.coTenants);

/**
 * Properties A→Z, units in natural order ("2" before "10"), a unit's leases by soonest end (as `currentLease`).
 * A later lease that hasn't started is left out when all its people already show in the unit (a renewal).
 * `scope`: only that property; `noUnit` then keeps the tenants whose last lease was there (as the Cards view does).
 */
export function buildTenantsByProperty(rows: TenantRow[], units: Unit[], properties: Property[], scope: string | null, today = todayUTC()): TenantsByPropertyData {
  const rowById = new Map(rows.map((r) => [r.tenant.id, r]));
  const leasesByUnit = new Map<string, Map<string, Lease>>();
  for (const lease of rows.flatMap((r) => r.leases)) {
    if (lease.status !== "ACTIVE") continue;
    const list = leasesByUnit.get(lease.unitId) ?? new Map<string, Lease>();
    leasesByUnit.set(lease.unitId, list.set(lease.id, lease));
  }

  const household = (lease: Lease): Household => {
    const people = lease.tenants.flatMap((t) => {
      const row = rowById.get(t.id);
      if (!row) return [];
      const coTenant = isCoTenant(lease, t.id);
      return [{ ...row, current: lease, coTenant, paying: coTenant ? [] : [lease] }];
    });
    return {
      lease,
      main: people.find((p) => !p.coTenant),
      coTenants: people.filter((p) => p.coTenant),
      startsOn: isNotStarted(lease, today) ? lease.startDate : null,
    };
  };

  const householdsOf = (unit: Unit): Household[] => {
    const shown = new Set<string>();
    const end = (l: Lease) => leaseEndDate(l) ?? "9999-12-31";
    return [...(leasesByUnit.get(unit.id)?.values() ?? [])]
      .sort((a, b) => end(a).localeCompare(end(b)))
      .map(household)
      .filter((h) => {
        const ids = householdRows(h).map((r) => r.tenant.id);
        if (h.startsOn && ids.every((id) => shown.has(id))) return false;
        for (const id of ids) shown.add(id);
        return true;
      });
  };

  return {
    properties: properties
      .filter((p) => !scope || p.id === scope)
      .map((p) => ({
        property: p,
        units: units
          .filter((u) => u.propertyId === p.id)
          .sort((a, b) => compareNatural(a.unitNumber, b.unitNumber))
          .map((unit) => ({ unit, households: householdsOf(unit) })),
      }))
      .filter((p) => p.units.length > 0)
      .sort((a, b) => compareNatural(a.property.name, b.property.name)),
    noUnit: rows
      .filter((r) => !r.leases.some((l) => l.status === "ACTIVE") && (!scope || r.current?.unit.property.id === scope))
      .sort((a, b) => compareNatural(a.tenant.fullName, b.tenant.fullName)),
  };
}

export interface ByPropertyFilter {
  search: string;
  /** The Lease status and Has balance filters on one row. */
  matches: (row: TenantRow) => boolean;
  /** True when one of those filters is on: vacant units hide. */
  filtering: boolean;
}

/**
 * Search and filters for this view. A match on anyone keeps their whole household, so a co-tenant never shows without the main
 * tenant. Vacant units match the search by unit, property or "vacant". Units and properties with nothing left are dropped.
 */
export function filterTenantsByProperty(data: TenantsByPropertyData, { search, matches, filtering }: ByPropertyFilter): TenantsByPropertyData {
  const term = search.trim().toLowerCase();
  const found = (texts: (string | null)[]) => !term || texts.some((t) => t?.toLowerCase().includes(term));
  const properties = data.properties.flatMap((p) => {
    const units = p.units.flatMap((u) => {
      if (u.households.length === 0) return !filtering && found([unitLabel(u.unit.unitNumber), p.property.name, "vacant"]) ? [u] : [];
      const households = u.households.filter((h) => {
        const people = householdRows(h);
        return people.some(matches) && found(people.flatMap(tenantSearchText));
      });
      return households.length > 0 ? [{ ...u, households }] : [];
    });
    return units.length > 0 ? [{ ...p, units }] : [];
  });
  return { properties, noUnit: data.noUnit.filter((r) => matches(r) && found(tenantSearchText(r))) };
}

/** The unit's rent: "Rent $2,850.00" from its lease (the first one listed), else "Listed rent $1,450.00"; null when not set. */
function rentText({ unit, households }: UnitGroup): string | null {
  const rent = households[0]?.lease.rent;
  if (rent) return `Rent ${formatCurrency(rent)}`;
  return unit.monthlyRent === null ? null : `Listed rent ${formatCurrency(unit.monthlyRent)}`;
}

/** The unit heading's facts, only the ones that are set: "2 beds · 1 bath · 850 sq ft · Rent $2,850.00". */
export function unitFacts(group: UnitGroup): string {
  const { unit } = group;
  return [unitBedsBaths(unit.unitType, unit.bathrooms), floorAreaText(unit.floorArea), rentText(group)].filter(Boolean).join(" · ");
}
