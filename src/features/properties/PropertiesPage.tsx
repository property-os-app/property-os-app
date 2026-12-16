import { useMemo, useState, type ReactNode } from "react";
import { Plus, SearchX } from "lucide-react";
import { Button, Dash, Select, Skeleton } from "@/components/atoms";
import { Card, EmptyState, FormField, InlineError, KpiCard, SearchInput } from "@/components/molecules";
import { CardGrid, KpiRow, PageHeader, Pagination, Toolbar } from "@/components/organisms";
import { errorText } from "@/lib/api";
import { formatPercent } from "@/lib/format";
import { labelOptions, plural, propertyTypeLabels } from "@/lib/labels";
import { useClientTable } from "@/lib/useClientTable";
import { useIsMobile } from "@/lib/useIsMobile";
import { useAuth } from "@/features/auth/authContext";
import { can } from "@/features/auth/permissions";
import { useLeases } from "@/features/leases/hooks";
import { useAddPropertyFlow } from "@/features/properties/AddPropertyFlow";
import { useManagers, useProperties } from "@/features/properties/hooks";
import { PropertiesTable } from "@/features/properties/PropertiesTable";
import { PropertyCard, PropertyCardSkeleton, type PropertyRow } from "@/features/properties/PropertyCard";
import { PropertyFormModal } from "@/features/properties/PropertyFormModal";
import { propertySorts } from "@/features/properties/propertySorts";
import {
  activeRentCentsByProperty,
  countUnits,
  emptyCounts,
  occupancy,
  typeBreakdown,
  unitCountsByProperty,
  unitStatusNote,
} from "@/features/properties/stats";
import { ValueSummaryCards } from "@/features/properties/ValueSummary";
import { MobileFilters, SortSelect } from "@/features/shared/MobileFilters";
import { useListView } from "@/features/shared/listView";
import { ViewToggle } from "@/features/shared/ViewToggle";
import { NoProperties } from "@/features/shared/NoProperties";
import { useUnits } from "@/features/units/hooks";
import type { Property } from "@/types/property";

type Filters = { type: string; manager: string };

const initialFilters: Filters = { type: "all", manager: "all" };
const propertyTypes = Object.keys(propertyTypeLabels);

const searchText = (r: PropertyRow) => [r.property.name, r.property.street, r.property.city, r.property.state, r.property.zip];

const matchFilters = (r: PropertyRow, f: Filters) =>
  (f.type === "all" || r.property.propertyType === f.type) &&
  (f.manager === "all" || r.property.managers.some((m) => m.id === f.manager));

/**
 * /properties: KPIs (the Owner gets the portfolio value), toolbar and the Cards or Table view; sorted in the browser, newest first by default. Ignores the sidebar property scope on purpose.
 * Unit totals and managers come with each property; GET /units is only for the counts by status (occupancy, vacant).
 */
export function PropertiesPage() {
  const { me } = useAuth();
  const user = me!;
  const role = user.role;
  const isOwner = role === "OWNER";
  const canCreate = can(user, "property.create");

  const canEdit = can(user, "property.edit");
  const showMoney = can(user, "property.value");
  const { sorts, options: sortOptions } = propertySorts(showMoney);

  const properties = useProperties();
  const units = useUnits();
  const leases = useLeases({ status: "ACTIVE" });
  const managers = useManagers();
  const isMobile = useIsMobile();

  const [view, setView] = useListView("properties", "cards");
  const addProperty = useAddPropertyFlow();
  const [editing, setEditing] = useState<Property | null>(null);
  const onEdit = canEdit ? setEditing : undefined;

  const countsByProperty = useMemo(() => unitCountsByProperty(units.data ?? []), [units.data]);
  const rentByProperty = useMemo(() => activeRentCentsByProperty(leases.data ?? []), [leases.data]);
  const rows = useMemo<PropertyRow[] | undefined>(
    () =>
      properties.data?.map((property) => {
        const counts = countsByProperty.get(property.id) ?? emptyCounts;
        return {
          property,
          counts,
          occupancy: occupancy(counts),
          rentCents: rentByProperty.get(property.id) ?? 0,
        };
      }),
    [properties.data, countsByProperty, rentByProperty],
  );

  const table = useClientTable<PropertyRow, Filters>({
    rows,
    searchText,
    initialFilters,
    matchFilters,
    sorts,
    inUrl: true,
    filterValues: {
      type: propertyTypes,
      // Kept while the managers load; managers can't use this filter.
      manager: (id) => (!isOwner ? false : managers.data ? managers.data.some((m) => m.id === id) : undefined),
    },
  });

  const failed = [properties, units, leases].find((q) => q.isError);
  const isLoading = !failed && (properties.isPending || units.isPending || leases.isPending);
  const retry = () => {
    for (const q of [properties, units, leases]) if (q.isError) void q.refetch();
  };

  const allUnits = useMemo(() => countUnits(units.data ?? []), [units.data]);
  const totalUnits = useMemo(() => (properties.data ?? []).reduce((sum, p) => sum + p.unitCount, 0), [properties.data]);
  const anyPhoto = properties.data?.some((p) => p.photoUrl) ?? false;
  const ready = !isLoading && !failed;
  const kpi = (value: ReactNode) => (ready ? value : failed ? <Dash /> : <Skeleton className="h-10 w-24" />);

  const state: "loading" | "error" | "empty" | "ideal" = failed
    ? "error"
    : isLoading
      ? "loading"
      : table.total === 0
        ? "empty"
        : "ideal";

  const addButton = canCreate ? (
    <Button variant="primary" icon={<Plus size={16} strokeWidth={1.5} />} onClick={addProperty.open}>
      Add property
    </Button>
  ) : undefined;

  const empty = {
    title: "No properties match your filters",
    description: "Try another search or filter.",
    action: <Button onClick={table.clearFilters}>Clear filters</Button>,
  };
  const error = { title: "Couldn't load properties", description: failed ? errorText(failed.error) : undefined, onRetry: retry };
  const pagination = table.showPagination ? (
    <Pagination page={table.page} pageCount={table.pageCount} onPageChange={table.setPage} summary={table.summary} />
  ) : undefined;

  const search = <SearchInput containerClassName="md:min-w-60" placeholder="Search properties" value={table.search} onChange={(e) => table.setSearch(e.target.value)} />;
  const typeSelect = (id?: string) => (
    <Select id={id} aria-label={id ? undefined : "Type"} value={table.filters.type} onChange={(e) => table.setFilter("type", e.target.value)}>
      <option value="all">All types</option>
      {labelOptions(propertyTypeLabels).map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </Select>
  );
  const managerSelect = (id?: string) => (
    <Select id={id} aria-label={id ? undefined : "Manager"} value={table.filters.manager} onChange={(e) => table.setFilter("manager", e.target.value)}>
      <option value="all">All managers</option>
      {managers.data?.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </Select>
  );

  if (properties.data?.length === 0) {
    return (
      <>
        <PageHeader title="Properties" />
        <NoProperties onAdd={addProperty.open} />
        {addProperty.modals}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Properties"
        description={ready ? `${plural(properties.data?.length ?? 0, "property", "properties")}, ${plural(totalUnits, "unit")}.` : undefined}
        actions={addButton}
      />

      <KpiRow className={showMoney ? undefined : "lg:grid-cols-3"}>
        {showMoney ? (
          <ValueSummaryCards />
        ) : (
          <>
            <KpiCard label="Total properties" value={kpi(properties.data?.length ?? 0)} note={ready ? typeBreakdown(properties.data ?? []) : undefined} />
            <KpiCard label="Total units" value={kpi(totalUnits)} note={ready ? unitStatusNote(allUnits) : undefined} />
          </>
        )}
        <KpiCard
          label="Occupancy"
          value={kpi(formatPercent(occupancy(allUnits)))}
          note={ready ? `${allUnits.OCCUPIED} of ${plural(allUnits.total, "unit")}` : undefined}
        />
      </KpiRow>

      {isMobile ? (
        <Toolbar className="flex-nowrap">
          {search}
          <MobileFilters count={table.activeFilterCount} resultCount={ready ? table.total : undefined} onClear={table.resetFilters}>
            <FormField label="Type" htmlFor="properties-type">
              {typeSelect("properties-type")}
            </FormField>
            {isOwner && (
              <FormField label="Manager" htmlFor="properties-manager">
                {managerSelect("properties-manager")}
              </FormField>
            )}
            <SortSelect id="properties-sort" sort={table.sort} onSortChange={table.setSort} options={sortOptions} />
          </MobileFilters>
        </Toolbar>
      ) : (
        <Toolbar>
          {search}
          <div className="w-44">{typeSelect()}</div>
          {isOwner && <div className="w-52">{managerSelect()}</div>}
          {/* Together, so both move to a second row when the first is full (Cards view at 1280). */}
          <div className="ml-auto flex items-center gap-3">
            {view === "cards" && <SortSelect compact id="properties-sort-desktop" sort={table.sort} onSortChange={table.setSort} options={sortOptions} />}
            <ViewToggle value={view} onChange={setView} />
          </div>
        </Toolbar>
      )}

      <div id={table.listId} className="flex scroll-mt-24 flex-col gap-6">
        {/* Phones always get the list cards (the Cards / Table toggle is hidden there; the saved choice is kept). */}
        {view === "table" || isMobile ? (
          <PropertiesTable
            rows={table.pageRows}
            state={state}
            sort={table.sort}
            onSortChange={table.setSort}
            empty={empty}
            error={error}
            footer={pagination}
            showMoney={showMoney}
            onEdit={onEdit}
          />
        ) : state === "error" ? (
          <InlineError {...error} />
        ) : state === "empty" ? (
          <Card padding="none">
            <EmptyState icon={<SearchX strokeWidth={1.5} />} {...empty} />
          </Card>
        ) : (
          <>
            <CardGrid max={2}>
              {state === "loading"
                ? Array.from({ length: 4 }).map((_, i) => <PropertyCardSkeleton key={i} />)
                : table.pageRows.map((row) => <PropertyCard key={row.property.id} row={row} showPhoto={anyPhoto} showMoney={showMoney} onEdit={onEdit} />)}
            </CardGrid>
            {pagination && <div className="flex items-center justify-between text-small text-text-secondary">{pagination}</div>}
          </>
        )}
      </div>

      {addProperty.modals}
      {editing && <PropertyFormModal property={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
