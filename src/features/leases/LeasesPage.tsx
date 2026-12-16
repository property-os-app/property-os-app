import { useMemo, useState, type ReactNode } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { History, Plus } from "lucide-react";
import { Badge, Button, Checkbox, Count, Dash, H2, Select, Skeleton } from "@/components/atoms";
import { FormField, KpiCard, SearchInput } from "@/components/molecules";
import { KpiRow, PageHeader, Pagination, Toolbar } from "@/components/organisms";
import { errorText } from "@/lib/api";
import { centsToAmount, formatCurrency } from "@/lib/format";
import { plural } from "@/lib/labels";
import { PAGE_KEY } from "@/lib/tableParams";
import { useClientTable, type SortColumn } from "@/lib/useClientTable";
import { useIsMobile } from "@/lib/useIsMobile";
import { useSectionPage } from "@/lib/useSectionPage";
import { useStoredView } from "@/lib/useStoredView";
import { useAuth } from "@/features/auth/authContext";
import { can } from "@/features/auth/permissions";
import { useActivateAction, useLeases } from "@/features/leases/hooks";
import { LeaseDeleteDialog } from "@/features/leases/LeaseDeleteDialog";
import { LeaseEndModal } from "@/features/leases/LeaseEndModal";
import type { LeasePageState } from "@/features/leases/LeasePage";
import { LeasesTable } from "@/features/leases/LeasesTable";
import { LeaseWizard } from "@/features/leases/LeaseWizard";
import { OldLeaseModal } from "@/features/leases/OldLeaseModal";
import { leaseEndDate } from "@/features/leases/leaseEnd";
import { leaseSearchText, leaseSection, matchFilters, matchStatus, statusFilters, type LeaseFilters, type LeaseSectionKey, type StatusFilter } from "@/features/leases/listSections";
import { compareLeasesDefault, expiresWithin, isPastEnd, pastEndNote, primaryTenant, startedThisMonth } from "@/features/leases/stats";
import { useAddPropertyFlow } from "@/features/properties/AddPropertyFlow";
import { useProperties } from "@/features/properties/hooks";
import { totalStartedRentCents } from "@/features/properties/portfolio";
import { useScope } from "@/features/scope/scopeContext";
import { MobileFilters, SortSelect, type SortOption } from "@/features/shared/MobileFilters";
import { useListView } from "@/features/shared/listView";
import { ViewToggle } from "@/features/shared/ViewToggle";
import { NoProperties } from "@/features/shared/NoProperties";
import type { Lease } from "@/types/lease";

const initialFilters: LeaseFilters = { status: "all" };
const filterValues = { status: statusFilters.map((f) => f.value) };
/** Each section's page in the URL: the current leases ?page=, Archive ?archivePage=. */
const ARCHIVE_PAGE_KEY = "archivePage";
const SECTION_PAGE_KEYS = [PAGE_KEY, ARCHIVE_PAGE_KEY];

const sorts: Record<string, SortColumn<Lease>> = {
  tenant: { kind: "text", value: (l) => primaryTenant(l)?.fullName },
  rent: { kind: "money", value: (l) => l.rent },
  expires: { kind: "date", value: (l) => leaseEndDate(l) },
  balance: { kind: "money", value: (l) => l.balance },
};

const sortOptions: SortOption[] = [
  { key: "tenant", label: "Tenant", kind: "text" },
  { key: "rent", label: "Rent", kind: "money" },
  { key: "expires", label: "Expires", kind: "date" },
  { key: "balance", label: "Balance", kind: "money" },
];

/** /leases: KPIs, one toolbar (search, status, Property = sidebar scope, view), then the current leases and, below, the Archive. Row click opens /leases/:id. */
export function LeasesPage() {
  const [params] = useSearchParams();
  // Old links: /leases?lease=ID -> /leases/ID.
  const legacyId = params.get("lease");
  if (legacyId) return <Navigate to={`/leases/${encodeURIComponent(legacyId)}`} replace />;
  return <LeasesList />;
}

function LeasesList() {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  // Phones always get cards; the saved choice is for wider screens.
  const [view, setView] = useListView("leases", "table");
  const cards = view === "cards" && !isMobile;
  const { me } = useAuth();
  const user = me!;
  const canCreate = can(user, "lease.create");
  const canEdit = can(user, "lease.edit");
  const { propertyId: scope, setPropertyId } = useScope();

  const properties = useProperties();
  // One list for both sections.
  const leases = useLeases({ propertyId: scope ?? undefined });
  // "Show old leases" off: ?old=hide. The Archive's own switch, so "Clear filters" leaves it alone.
  const [params, setParams] = useSearchParams();
  const hideOld = params.get("old") === "hide";
  const [archiveView, setArchiveView] = useStoredView("propertyos.leases.archive", ["open", "closed"], "open");
  const archiveOpen = archiveView === "open";
  const activate = useActivateAction();

  const [adding, setAdding] = useState(false);
  const [addingOld, setAddingOld] = useState(false);
  const [editLease, setEditLease] = useState<Lease | null>(null);
  const [endLease, setEndLease] = useState<Lease | null>(null);
  const [deleteLease, setDeleteLease] = useState<Lease | null>(null);
  const addProperty = useAddPropertyFlow();

  // Default order: ACTIVE by soonest end, then DRAFT newest first, then ENDED / TERMINATED latest real end first.
  const rows = useMemo(() => leases.data?.filter((l) => !hideOld || !l.isHistorical).sort(compareLeasesDefault), [leases.data, hideOld]);
  const table = useClientTable<Lease, LeaseFilters>({
    rows,
    searchText: leaseSearchText,
    initialFilters,
    matchFilters,
    sorts,
    inUrl: true,
    filterValues,
    sectionPageKeys: SECTION_PAGE_KEYS,
  });
  const sections = useMemo(
    () => ({
      current: table.filteredRows.filter((l) => leaseSection(l) === "current"),
      archive: table.filteredRows.filter((l) => leaseSection(l) === "archive"),
    }),
    [table.filteredRows],
  );
  const pages = { current: useSectionPage(sections.current, PAGE_KEY), archive: useSectionPage(sections.archive, ARCHIVE_PAGE_KEY) };

  const all = useMemo(() => leases.data ?? [], [leases.data]);
  const kpis = useMemo(() => {
    const active = all.filter((l) => l.status === "ACTIVE");
    return {
      active: active.length,
      started: startedThisMonth(all),
      expiring60: active.filter((l) => expiresWithin(l, 60)).length,
      endingSoon: active.filter((l) => l.endingSoon).length,
      pastEnd: active.filter((l) => isPastEnd(l)),
      rentCents: totalStartedRentCents(all),
    };
  }, [all]);
  const ready = leases.isSuccess;
  const kpi = (value: ReactNode) => (ready ? value : leases.isError ? <Dash /> : <Skeleton className="h-10 w-24" />);

  const addButton = (variant: "primary" | "secondary") =>
    canCreate ? (
      <Button variant={variant} icon={<Plus size={16} strokeWidth={1.5} />} onClick={() => setAdding(true)}>
        Add lease
      </Button>
    ) : undefined;

  const empty = {
    title: "No leases yet",
    description: scope ? "This property has no leases yet." : "Add a lease to a unit to start tracking it.",
    action: addButton("secondary"),
  };
  const error = { title: "Couldn't load leases", description: leases.isError ? errorText(leases.error) : undefined, onRetry: () => void leases.refetch() };

  const onActivate = async (l: Lease) => {
    const failure = await activate.run(l.id);
    // A failed activation opens the lease page with the reason and the "Edit lease" button.
    if (failure) void navigate(`/leases/${encodeURIComponent(l.id)}`, { state: { from: "leases", activateError: failure } satisfies LeasePageState });
  };

  const statusSelect = (id?: string) => (
    <Select id={id} aria-label={id ? undefined : "Lease status"} value={table.filters.status} onChange={(e) => table.setFilter("status", e.target.value as StatusFilter)}>
      {statusFilters.map((f) => (
        <option key={f.value} value={f.value}>
          {f.value === "all" || !rows ? f.label : `${f.label} (${rows.filter((l) => matchStatus(l, f.value)).length})`}
        </option>
      ))}
    </Select>
  );
  const search = <SearchInput containerClassName={isMobile ? undefined : "min-w-72"} placeholder="Search tenant, unit or lease number" value={table.search} onChange={(e) => table.setSearch(e.target.value)} />;
  const propertySelect = (id?: string) => (
    <Select id={id} aria-label={id ? undefined : "Property"} value={scope ?? "all"} onChange={(e) => setPropertyId(e.target.value === "all" ? null : e.target.value)}>
      <option value="all">All properties</option>
      {properties.data?.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </Select>
  );
  const oldToggle = (
    <Checkbox
      id="leases-old"
      label="Show old leases"
      className="whitespace-nowrap text-small"
      checked={!hideOld}
      onChange={(e) => {
        const show = e.target.checked;
        setParams(
          (prev) => {
            const out = new URLSearchParams(prev);
            if (show) out.delete("old");
            else out.set("old", "hide");
            out.delete(ARCHIVE_PAGE_KEY);
            return out;
          },
          { replace: true, preventScrollReset: true },
        );
      }}
    />
  );

  const tableProps = {
    cards,
    sort: table.sort,
    onSortChange: table.setSort,
    onOpen: (l: Lease) => void navigate(`/leases/${encodeURIComponent(l.id)}`, { state: { from: "leases" } satisfies LeasePageState }),
    onEdit: canEdit ? setEditLease : undefined,
    onActivate: canEdit ? (l: Lease) => void onActivate(l) : undefined,
    onEnd: canEdit ? setEndLease : undefined,
    onDelete: canEdit ? setDeleteLease : undefined,
  };
  /** One section's list, or a muted line when nothing is left in it. */
  const sectionList = (key: LeaseSectionKey) => {
    const p = pages[key];
    if (p.total === 0) {
      const text = key === "archive" ? (table.isFiltered || hideOld ? "No archived leases match" : "No archived leases") : table.isFiltered ? "No leases match" : "No current leases";
      return <p className="m-0 text-body text-text-secondary">{text}</p>;
    }
    return (
      <div id={p.listId} className="scroll-mt-24">
        <LeasesTable
          {...tableProps}
          quiet={key === "archive"}
          rows={p.pageRows}
          state="ideal"
          footer={p.showPagination ? <Pagination page={p.page} pageCount={p.pageCount} onPageChange={p.setPage} summary={p.summary} /> : undefined}
        />
      </div>
    );
  };

  if (properties.data?.length === 0) {
    return (
      <>
        <PageHeader title="Leases" />
        <NoProperties onAdd={addProperty.open} />
        {addProperty.modals}
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Leases"
        description={ready ? `Lease lifecycle for ${plural(all.length, "lease")}, with signature status.` : undefined}
        actions={
          canCreate ? (
            <>
              <Button icon={<History size={16} strokeWidth={1.5} />} onClick={() => setAddingOld(true)}>
                Add old lease
              </Button>
              {addButton("primary")}
            </>
          ) : undefined
        }
      />

      <KpiRow>
        <KpiCard
          label="Active"
          tone="success"
          value={kpi(kpis.active)}
          delta={ready ? { direction: "up", label: String(kpis.started) } : undefined}
          note={ready ? "started this month" : undefined}
        />
        <KpiCard
          label="Expiring in 60 days"
          tone="warning"
          value={kpi(kpis.expiring60)}
          note={ready && kpis.endingSoon > 0 ? <Badge tone="danger">{kpis.endingSoon} under 30 days</Badge> : undefined}
        />
        <KpiCard label="Past end date" tone="danger" value={kpi(kpis.pastEnd.length)} note={ready ? pastEndNote(kpis.pastEnd) : undefined} />
        <KpiCard
          label="Monthly rent"
          value={kpi(formatCurrency(centsToAmount(kpis.rentCents)))}
          delta={ready ? { direction: "flat", label: "/ mo" } : undefined}
        />
      </KpiRow>

      {isMobile ? (
        <Toolbar className="flex-nowrap">
          {search}
          <MobileFilters
            count={table.activeFilterCount}
            resultCount={ready ? table.total : undefined}
            onClear={table.resetFilters}
          >
            <FormField label="Status" htmlFor="leases-status">
              {statusSelect("leases-status")}
            </FormField>
            <FormField label="Property (all pages)" htmlFor="leases-property">
              {propertySelect("leases-property")}
            </FormField>
            <SortSelect id="leases-sort" sort={table.sort} onSortChange={table.setSort} options={sortOptions} />
          </MobileFilters>
        </Toolbar>
      ) : (
        <Toolbar>
          {search}
          <div className="w-44">{statusSelect()}</div>
          <div className="w-52">{propertySelect()}</div>
          <div className="ml-auto">
            <ViewToggle value={view} onChange={setView} />
          </div>
        </Toolbar>
      )}

      {!ready || all.length === 0 ? (
        <LeasesTable {...tableProps} rows={[]} state={leases.isError ? "error" : ready ? "empty" : "loading"} empty={empty} error={error} />
      ) : (
        <>
          <section aria-label="Leases" className="flex flex-col gap-4">
            {/* Cards have no column headers to sort by. Not in the toolbar: it must stay on one row at 1280. */}
            {cards && (
              <div className="self-end">
                <SortSelect compact id="leases-sort-desktop" sort={table.sort} onSortChange={table.setSort} options={sortOptions} />
              </div>
            )}
            {sectionList("current")}
            {table.total === 0 && table.isFiltered && (
              <Button className="self-start" onClick={table.clearFilters}>
                Clear filters
              </Button>
            )}
          </section>

          <section aria-labelledby="leases-archive" className="mt-4 flex flex-col gap-4 border-t-2 border-border-strong pt-8">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="flex items-center gap-2">
                <H2 id="leases-archive">Archive</H2>
                <Count>{sections.archive.length}</Count>
              </div>
              <Button size="sm" aria-expanded={archiveOpen} aria-controls="leases-archive-list" onClick={() => setArchiveView(archiveOpen ? "closed" : "open")}>
                {archiveOpen ? "Hide" : "Show"}
                <span className="sr-only">archive</span>
              </Button>
              {archiveOpen && <div className="ml-auto">{oldToggle}</div>}
            </div>
            <div id="leases-archive-list" hidden={!archiveOpen}>
              {archiveOpen && sectionList("archive")}
            </div>
          </section>
        </>
      )}

      {adding && <LeaseWizard onClose={() => setAdding(false)} />}
      {addingOld && <OldLeaseModal presetPropertyId={scope ?? undefined} onClose={() => setAddingOld(false)} />}
      {editLease && <LeaseWizard lease={editLease} onClose={() => setEditLease(null)} />}
      {endLease && <LeaseEndModal lease={endLease} onClose={() => setEndLease(null)} />}
      <LeaseDeleteDialog lease={deleteLease} onClose={() => setDeleteLease(null)} />
    </>
  );
}
