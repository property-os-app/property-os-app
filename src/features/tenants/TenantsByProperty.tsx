import { useMemo, useState, type ComponentType, type ReactNode } from "react";
import { SearchX, Users } from "lucide-react";
import { Button, H2, Skeleton, Small } from "@/components/atoms";
import { Card, EmptyState, InlineError, SegmentedControl } from "@/components/molecules";
import { CardGrid } from "@/components/organisms";
import { errorText } from "@/lib/api";
import { useIsMobile } from "@/lib/useIsMobile";
import { useAuth } from "@/features/auth/authContext";
import { can } from "@/features/auth/permissions";
import { useLeases } from "@/features/leases/hooks";
import { useProperties } from "@/features/properties/hooks";
import { PropertyFormModal } from "@/features/properties/PropertyFormModal";
import { buildPropertyRows } from "@/features/properties/stats";
import { buildTenantsByProperty, filterTenantsByProperty } from "@/features/tenants/byProperty";
import { byPropertyLayouts, useByPropertyLayout, type ByPropertyLayoutProps } from "@/features/tenants/byPropertyLayouts";
import { ByPropertyUnits, type CardActions } from "@/features/tenants/ByPropertyUnits";
import { useTenants } from "@/features/tenants/hooks";
import { TenantCard, TenantCardSkeleton } from "@/features/tenants/TenantCard";
import { TenantDeleteDialog } from "@/features/tenants/TenantDeleteDialog";
import { TenantFormModal } from "@/features/tenants/TenantFormModal";
import { TenantListCard } from "@/features/tenants/TenantListCard";
import { buildTenantRows, matchesTenantFilters, type TenantFilters, type TenantRow } from "@/features/tenants/stats";
import { useUnits } from "@/features/units/hooks";
import type { Property } from "@/types/property";

/** The gap between panels. */
const LIST = "flex flex-col gap-8 md:gap-10";

const NO_FILTERS: TenantFilters = { lease: "all", balance: "any" };

export interface TenantsByPropertyProps {
  /** Only this property; null or left out = all. */
  scope?: string | null;
  search?: string;
  filters?: TenantFilters;
  /** "Clear filters" in the empty state; left out = no button. */
  onClearFilters?: () => void;
}

/**
 * Who lives where: a panel per property (its card, then its units with the main tenant's card and the co-tenants next to it),
 * then the tenants with no current unit. Self-contained (loads its data, owns its states, Edit and Delete), so any page can
 * show it. Cards and unit headings open their page with `from: "tenants"` (Back returns here). How a panel is laid out comes
 * from `byPropertyLayouts`; the Design switch on top picks one.
 */
export function TenantsByProperty(props: TenantsByPropertyProps) {
  const [{ id, Layout }, setLayout] = useByPropertyLayout();
  return (
    <div className="flex min-w-0 flex-col gap-5">
      {byPropertyLayouts.length > 1 && (
        <div>
          <SegmentedControl
            aria-label="Layout"
            value={id}
            onChange={setLayout}
            segments={byPropertyLayouts.map((l) => ({ value: l.id, label: l.label }))}
            className="max-md:w-full max-md:[&>button]:h-9 max-md:[&>button]:flex-1 max-md:[&>button]:justify-center"
          />
        </div>
      )}
      <PropertyPanels {...props} Layout={Layout} />
    </div>
  );
}

function PropertyPanels({ scope = null, search = "", filters = NO_FILTERS, onClearFilters, Layout }: TenantsByPropertyProps & { Layout: ComponentType<ByPropertyLayoutProps> }) {
  const { me } = useAuth();
  const user = me!;
  const isMobile = useIsMobile();
  const tenants = useTenants();
  const leases = useLeases();
  const units = useUnits();
  const properties = useProperties();
  const [editId, setEditId] = useState<string | null>(null);
  const [editProperty, setEditProperty] = useState<Property | null>(null);
  const [deleteRow, setDeleteRow] = useState<TenantRow | null>(null);

  const data = useMemo(
    () =>
      tenants.data && leases.data && units.data && properties.data
        ? buildTenantsByProperty(buildTenantRows(tenants.data, leases.data), units.data, properties.data, scope)
        : undefined,
    [tenants.data, leases.data, units.data, properties.data, scope],
  );
  // Always the whole property (all its units), whatever the search and filters show.
  const propertyRows = useMemo(
    () => new Map(buildPropertyRows(properties.data ?? [], units.data ?? [], leases.data ?? []).map((r) => [r.property.id, r])),
    [properties.data, units.data, leases.data],
  );
  const shown = useMemo(
    () =>
      data &&
      filterTenantsByProperty(data, {
        search,
        matches: (row) => matchesTenantFilters(row, filters),
        filtering: filters.lease !== "all" || filters.balance !== "any",
      }),
    [data, search, filters],
  );

  const queries = [tenants, leases, units, properties];
  const failed = queries.find((q) => q.isError);
  if (failed) {
    const retry = () => {
      for (const q of queries) if (q.isError) void q.refetch();
    };
    return <InlineError title="Couldn't load tenants" description={errorText(failed.error)} onRetry={retry} />;
  }
  if (!data || !shown) return <LoadingGroups />;
  if (shown.properties.length === 0 && shown.noUnit.length === 0) {
    const nothing = data.properties.length === 0 && data.noUnit.length === 0;
    return (
      <Card padding="none">
        {nothing ? (
          <EmptyState icon={<Users strokeWidth={1.5} />} title={scope ? "No units or tenants on this property" : "No tenants yet"} description="Units and their tenants show here." />
        ) : (
          <EmptyState
            icon={<SearchX strokeWidth={1.5} />}
            title="No tenants match your filters"
            description="Try another search or filter."
            action={onClearFilters && <Button onClick={onClearFilters}>Clear filters</Button>}
          />
        )}
      </Card>
    );
  }

  const actions: CardActions = {
    onEdit: can(user, "tenant.edit") ? (r) => setEditId(r.tenant.id) : undefined,
    onDelete: can(user, "tenant.delete") ? (r) => setDeleteRow(r) : undefined,
  };
  // A manager only sees the leases of their own properties, so "no unit" is only true there.
  const noUnitTitle = user.role === "OWNER" ? "No current unit" : "No current unit in your properties";

  return (
    <div className={LIST}>
      {shown.properties.map(({ property, units: groups }) => (
        <Panel key={property.id} label={property.name}>
          <Layout
            row={propertyRows.get(property.id)!}
            showMoney={can(user, "property.value")}
            onEditProperty={can(user, "property.edit") ? setEditProperty : undefined}
          >
            <ByPropertyUnits units={groups} {...actions} />
          </Layout>
        </Panel>
      ))}
      {shown.noUnit.length > 0 && (
        <Panel label={noUnitTitle}>
          <div className="@container flex flex-col gap-5">
            <header className="border-b border-border-strong pb-3">
              <H2 className="break-words">{noUnitTitle}</H2>
              <Small className="block">Not on an active lease</Small>
            </header>
            <CardGrid className="md:grid-cols-2 xl:grid-cols-2 @4xl:grid-cols-3">
              {shown.noUnit.map((row) =>
                isMobile ? <TenantListCard key={row.tenant.id} row={row} {...actions} /> : <TenantCard key={row.tenant.id} row={row} {...actions} />,
              )}
            </CardGrid>
          </div>
        </Panel>
      )}
      {editId && <TenantFormModal tenantId={editId} onClose={() => setEditId(null)} />}
      {editProperty && <PropertyFormModal property={editProperty} onClose={() => setEditProperty(null)} />}
      <TenantDeleteDialog tenant={deleteRow?.tenant ?? null} onClose={() => setDeleteRow(null)} />
    </div>
  );
}

/** One section of the view on its own surface, so it's clear where the next property starts. */
function Panel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="min-w-0 rounded-card border border-border-strong bg-surface-2 p-3 md:p-5">
      {children}
    </section>
  );
}

/** Loading placeholder: two property panels with a unit each. */
function LoadingGroups() {
  return (
    <div aria-busy="true" aria-label="Loading tenants" className={LIST}>
      {[0, 1].map((i) => (
        <Panel key={i} label="Loading">
          <div className="flex flex-col gap-5">
            <Skeleton className="h-48" />
            <CardGrid>
              <TenantCardSkeleton />
            </CardGrid>
          </div>
        </Panel>
      ))}
    </div>
  );
}
