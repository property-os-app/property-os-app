import { Link } from "react-router";
import { Caption, H3, Small } from "@/components/atoms";
import { StatusBadge } from "@/components/molecules";
import { formatDate } from "@/lib/format";
import { unitLabel } from "@/lib/labels";
import { useIsMobile } from "@/lib/useIsMobile";
import { unitFacts, type Household, type UnitGroup } from "@/features/tenants/byProperty";
import { CoTenantCard } from "@/features/tenants/CoTenantCard";
import { TenantCard } from "@/features/tenants/TenantCard";
import { TenantListCard } from "@/features/tenants/TenantListCard";
import type { TenantMenuProps } from "@/features/tenants/TenantParts";
import type { UnitPageState } from "@/features/units/origin";

export type CardActions = Pick<TenantMenuProps, "onEdit" | "onDelete">;

/** A property's units with a divider between them. The tenant cards' columns follow the width it gets, so it fits any layout. */
export function ByPropertyUnits({ units, ...actions }: CardActions & { units: UnitGroup[] }) {
  const isMobile = useIsMobile();
  return (
    <div className="@container flex flex-col divide-y divide-border-strong *:py-5 *:first:pt-0 *:last:pb-0">
      {units.map((u) => (
        <UnitSection key={u.unit.id} group={u} isMobile={isMobile} {...actions} />
      ))}
    </div>
  );
}

/** The link stretched over a unit heading, like the cards: the whole heading opens the page. The heading's content ignores the pointer. */
function HeadingLink({ to, state, label }: { to: string; state: UnitPageState; label: string }) {
  return <Link to={to} state={state} aria-label={label} className="absolute -inset-x-2 -inset-y-1 rounded-control transition-colors duration-fast hover:bg-surface-3 focus-visible:focus-ring" />;
}

/** "Unit 1" with its facts, rent and (when not occupied) status badge, then the people on its lease. A vacant unit is just the heading. */
function UnitSection({ group, isMobile, ...actions }: CardActions & { group: UnitGroup; isMobile: boolean }) {
  const { unit, households } = group;
  const label = unitLabel(unit.unitNumber);
  return (
    <section aria-label={label} className="flex min-w-0 flex-col gap-2">
      <div className="relative">
        <HeadingLink to={`/units/${encodeURIComponent(unit.id)}`} state={{ from: "tenants" }} label={`Open ${label}`} />
        <div className="pointer-events-none relative flex flex-wrap items-center gap-x-3 gap-y-1">
          <H3 className="break-words">{label}</H3>
          {unit.status !== "OCCUPIED" && <StatusBadge domain="unit" status={unit.status} />}
          <Small className="tabular max-md:basis-full">{unitFacts(group)}</Small>
        </div>
      </div>
      {households.length === 0
        ? unit.status === "OCCUPIED" && <Small className="block text-text-muted">No active lease</Small>
        : households.map((h) => <HouseholdRow key={h.lease.id} household={h} isMobile={isMobile} {...actions} />)}
    </section>
  );
}

/** The main tenant's full card first, the smaller co-tenant cards next to it (under it when narrow). Columns follow the width of the units column. */
function HouseholdRow({ household: { main, coTenants, startsOn }, isMobile, ...actions }: CardActions & { household: Household; isMobile: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-2">
      {startsOn && <Caption>Starts {formatDate(startsOn)}</Caption>}
      {/* Two rows for the main card (see TenantCard); the first one takes the extra height when the co-tenants are taller. */}
      <div className="grid grid-cols-1 grid-rows-[1fr_auto] gap-3 *:min-w-0 @lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] @lg:gap-4 @4xl:grid-cols-3">
        {main && (isMobile ? <TenantListCard row={main} {...actions} /> : <TenantCard row={main} {...actions} />)}
        {coTenants.length > 0 && (
          <div className="row-span-2 grid grid-cols-1 items-start gap-3 self-start *:min-w-0 @4xl:col-span-2 @4xl:grid-cols-2 @4xl:gap-4">
            {coTenants.map((row) => (
              <CoTenantCard key={row.tenant.id} row={row} {...actions} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
