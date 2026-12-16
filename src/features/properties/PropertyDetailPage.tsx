import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Building2, CalendarDays, Hammer, Landmark, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { Avatar, Button, Caption, H1, Num, Skeleton, Small } from "@/components/atoms";
import { Card, CardHeader, EmptyState, IconTile, IconTileGrid, InlineError, KebabMenu, SectionCard, Tabs, toast } from "@/components/molecules";
import { ConfirmDialog } from "@/components/organisms";
import { usePageTitle } from "@/app/pageTitle";
import { ApiError, errorText } from "@/lib/api";
import { centsToAmount, formatCurrency, formatDate, formatPercent } from "@/lib/format";
import { plural, propertyTypeLabels } from "@/lib/labels";
import { useAuth } from "@/features/auth/authContext";
import { can } from "@/features/auth/permissions";
import { DocumentsPanel } from "@/features/documents/DocumentsPanel";
import { useDocuments } from "@/features/documents/hooks";
import { useLeases } from "@/features/leases/hooks";
import { useDeleteProperty, useProperty } from "@/features/properties/hooks";
import { PropertyPhoto } from "@/features/properties/PropertyPhoto";
import { PropertyFormModal } from "@/features/properties/PropertyFormModal";
import { PropertyManagersCard } from "@/features/properties/PropertyManagersCard";
import { PropertyUnitsTable } from "@/features/properties/PropertyUnitsTable";
import { activeRentCentsByProperty, buildUnitRows, countUnits, formatAddress, needsAttention, occupancy } from "@/features/properties/stats";
import { CopyButton } from "@/features/shared/CopyButton";
import { BackBreadcrumb, Tile } from "@/features/shared/DetailParts";
import { textLink } from "@/features/shared/linkClass";
import { NotSet } from "@/features/shared/Missing";
import { useUnits } from "@/features/units/hooks";
import { useTabParam } from "@/features/shared/detailNav";
import type { UnitPageState } from "@/features/units/origin";
import { UnitDeleteDialog } from "@/features/units/UnitDeleteDialog";
import { UnitFormModal } from "@/features/units/UnitFormModal";
import { UnitRowMenu } from "@/features/units/UnitRowMenu";
import type { Property } from "@/types/property";
import type { Unit } from "@/types/unit";

type Tab = "overview" | "units" | "documents";
const TABS: Tab[] = ["overview", "units", "documents"];

/** Router state from the Properties list (cards and table): back goes back in history, so its filters and search stay. */
export interface PropertyPageState {
  from?: "properties";
}

const propertiesCrumb = { label: "Properties", to: "/properties" };

/** [←] Properties › Current. Opened directly (no `from`), the arrow opens /properties. */
function PageTop({ current }: { current: ReactNode }) {
  const location = useLocation();
  const from = (location.state as PropertyPageState | null)?.from;
  return <BackBreadcrumb parent={propertiesCrumb} current={current} backInHistory={from === "properties"} />;
}

/** /properties/:id: header card with KPIs and managers (embedded in the property; the Managers card fetches emails), Overview and Units tabs, edit and delete (OWNER). */
export function PropertyDetailPage() {
  const { id = "" } = useParams();
  const property = useProperty(id);
  usePageTitle(property.data?.name);

  // A 404 also means "not visible to this manager".
  if (property.error instanceof ApiError && property.error.status === 404) {
    return (
      <>
        <PageTop current="Not found" />
        <Card padding="none">
          <EmptyState
            icon={<Building2 strokeWidth={1.5} />}
            title="Property not found"
            description="It doesn't exist, was deleted, or isn't assigned to you."
            action={
              <Link to="/properties" className={textLink}>
                Back to Properties
              </Link>
            }
          />
        </Card>
      </>
    );
  }
  if (property.isError) {
    return (
      <>
        <PageTop current="Property" />
        <InlineError title="Couldn't load this property" description={errorText(property.error)} onRetry={() => void property.refetch()} />
      </>
    );
  }
  if (property.isPending) {
    return (
      <>
        <PageTop current={<Skeleton className="inline-block h-3 w-24" />} />
        <Card>
          <div className="flex flex-col gap-6 md:flex-row">
            <Skeleton className="h-[180px] w-full shrink-0 md:w-[280px]" />
            <div className="flex flex-1 flex-col gap-3">
              <Skeleton className="h-7 w-64" />
              <Skeleton className="h-4 w-96 max-w-full" />
              <Skeleton className="mt-2 h-20" />
            </div>
          </div>
        </Card>
      </>
    );
  }
  return <PropertyDetail property={property.data} />;
}

function PropertyDetail({ property }: { property: Property }) {
  const navigate = useNavigate();
  const { me } = useAuth();
  const user = me!;
  const units = useUnits({ propertyId: property.id });
  const leases = useLeases({ propertyId: property.id });
  const del = useDeleteProperty();
  const documents = useDocuments({ owner: "properties", ownerId: property.id });

  // In ?tab=, so Back from a unit page returns to the same tab.
  const [tab, setTab] = useTabParam(TABS);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [addingUnit, setAddingUnit] = useState(false);
  const [editingUnit, setEditingUnit] = useState<Unit | null>(null);
  const [deletingUnit, setDeletingUnit] = useState<Unit | null>(null);
  const openUnit = (unitId: string) =>
    void navigate(`/units/${encodeURIComponent(unitId)}`, { state: { from: "property", property: { id: property.id, name: property.name } } satisfies UnitPageState });
  const canAddUnit = can(user, "unit.create");

  const rows = useMemo(() => buildUnitRows(units.data ?? [], leases.data ?? []), [units.data, leases.data]);
  const attention = useMemo(() => rows.filter(needsAttention), [rows]);
  const counts = useMemo(() => countUnits(units.data ?? []), [units.data]);
  const rentCents = useMemo(() => activeRentCentsByProperty(leases.data ?? []).get(property.id) ?? 0, [leases.data, property.id]);

  const unitsLoading = units.isPending;
  const rentLoading = leases.isPending;
  const occ = occupancy(counts);
  const acquired = formatDate(property.acquisitionDate);

  const tableFailed = units.isError ? units : leases.isError ? leases : null;
  const tableState = tableFailed ? "error" : units.isPending || leases.isPending ? "loading" : "ideal";
  const tableError = {
    title: "Couldn't load units",
    description: tableFailed ? errorText(tableFailed.error) : undefined,
    onRetry: () => {
      if (units.isError) void units.refetch();
      if (leases.isError) void leases.refetch();
    },
  };

  const onDelete = () => {
    del.mutate(property.id, {
      onSuccess: () => {
        setDeleting(false);
        toast.success(`Property ${property.name} deleted`);
        navigate("/properties");
      },
    });
  };

  return (
    <>
      <PageTop current={property.name} />

      <Card padding="none">
        <div className="flex flex-col gap-6 p-6 md:flex-row">
          <PropertyPhoto property={property} canEdit={can(user, "property.edit")} className="w-full shrink-0 md:w-[280px]" />
          <div className="flex min-w-0 flex-1 flex-col gap-5">
            {/* Phones: the actions go under the name and fill the width (44px). */}
            <div className="flex items-start justify-between gap-4 max-md:flex-col">
              <div className="min-w-0">
                <H1>{property.name}</H1>
                <Small className="mt-1 block">
                  {formatAddress(property)} · Acquired {acquired} · {plural(property.unitCount, "unit")}
                </Small>
              </div>
              {(can(user, "property.edit") || canAddUnit) && (
                <div className="flex shrink-0 items-center gap-2 max-md:w-full">
                  {can(user, "property.edit") && (
                    <Button className="max-md:h-11 max-md:flex-1" icon={<Pencil size={16} strokeWidth={1.5} />} onClick={() => setEditing(true)}>
                      Edit property
                    </Button>
                  )}
                  {canAddUnit && (
                    <Button variant="primary" className="max-md:h-11 max-md:flex-1" icon={<Plus size={16} strokeWidth={1.5} />} onClick={() => setAddingUnit(true)}>
                      Add unit
                    </Button>
                  )}
                  {can(user, "property.delete") && (
                    <KebabMenu
                      label="Property actions"
                      items={[
                        {
                          label: "Delete property",
                          icon: <Trash2 strokeWidth={1.5} />,
                          destructive: true,
                          onSelect: () => {
                            del.reset();
                            setDeleting(true);
                          },
                        },
                      ]}
                    />
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Tile label="Occupancy" loading={unitsLoading} value={formatPercent(occ)} note={`${counts.OCCUPIED} of ${plural(counts.total, "unit")}`} />
              <Tile
                label="Monthly rent"
                loading={rentLoading}
                value={formatCurrency(centsToAmount(rentCents))}
                note="From active leases"
                className="text-success"
              />
              <Tile label="Units" loading={unitsLoading} value={property.unitCount} note={`${counts.VACANT} vacant`} />
              <Tile label="Current value" loading={false} value={formatCurrency(property.propertyValue)} note={`Acquired ${acquired}`} />
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {property.managers.length === 0 ? (
                <Caption>No manager assigned</Caption>
              ) : (
                property.managers.map((m) => (
                  <span key={m.id} className="flex items-center gap-2">
                    <Avatar name={m.name} size={24} />
                    <Small>{m.name}, Property Manager</Small>
                  </span>
                ))
              )}
            </div>
          </div>
        </div>
        <div className="px-6">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            className="border-b-0"
            tabs={[
              { value: "overview", label: "Overview" },
              { value: "units", label: "Units", count: units.data?.length },
              { value: "documents", label: "Documents", count: documents.data?.length },
            ]}
          />
        </div>
      </Card>

      {tab === "overview" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
          <SectionCard
            title="Property"
            subtitle="Type, address and purchase"
            action={
              can(user, "property.edit") && (
                <Button size="sm" icon={<Pencil size={14} strokeWidth={1.5} />} onClick={() => setEditing(true)} className="max-md:h-11">
                  Edit
                </Button>
              )
            }
          >
            <IconTileGrid>
              <IconTile icon={<Building2 strokeWidth={1.5} />} label="Type" value={propertyTypeLabels[property.propertyType]} />
              <IconTile
                icon={<MapPin strokeWidth={1.5} />}
                label="Address"
                value={formatAddress(property)}
                action={<CopyButton text={formatAddress(property)} what="address" />}
              />
              <IconTile icon={<CalendarDays strokeWidth={1.5} />} label="Acquired" value={acquired} />
              <IconTile icon={<Hammer strokeWidth={1.5} />} label="Year built" value={property.yearBuilt !== null ? String(property.yearBuilt) : <NotSet />} />
              <IconTile icon={<Landmark strokeWidth={1.5} />} label="Value" value={<Num>{formatCurrency(property.propertyValue)}</Num>} note={`Acquired ${acquired}`} className="sm:col-span-2" />
            </IconTileGrid>
          </SectionCard>
          {property.description && (
            <SectionCard title="Description">
              <div className="rounded-control bg-surface-2 p-4 break-words whitespace-pre-line text-text-primary">{property.description}</div>
            </SectionCard>
          )}
          <Card padding="none" className="self-stretch">
            <div className="px-5 pt-5">
              <CardHeader
                title="Units needing attention"
                action={
                  units.data && units.data.length > 0 ? (
                    <button type="button" onClick={() => setTab("units")} className={textLink}>
                      All {plural(units.data.length, "unit")}
                    </button>
                  ) : undefined
                }
              />
            </div>
            <PropertyUnitsTable
              caption="Units needing attention"
              rows={attention}
              onRowClick={(r) => openUnit(r.unit.id)}
              state={tableState}
              error={tableError}
              empty={
                counts.total === 0
                  ? { title: "No units yet", description: "This property has no units." }
                  : { title: "All units are occupied.", description: "No vacant units and no leases ending soon." }
              }
            />
          </Card>
          </div>
          <div className="flex min-w-0 flex-col gap-6 lg:col-span-4">
            <PropertyManagersCard property={property} canAssign={can(user, "manager.assign")} />
          </div>
        </div>
      ) : tab === "documents" ? (
        <DocumentsPanel target={{ owner: "properties", ownerId: property.id }} emptyText="No documents on this property yet." />
      ) : (
        <Card padding="none">
          <PropertyUnitsTable
            caption="Units"
            rows={rows}
            onRowClick={(r) => openUnit(r.unit.id)}
            menu={({ unit }) => (
              <UnitRowMenu
                unit={unit}
                onView={() => openUnit(unit.id)}
                onEdit={can(user, "unit.edit") ? () => setEditingUnit(unit) : undefined}
                onDelete={can(user, "unit.delete") ? () => setDeletingUnit(unit) : undefined}
              />
            )}
            state={tableState}
            error={tableError}
            empty={{ title: "No units yet", description: "This property has no units." }}
          />
        </Card>
      )}

      {editing && <PropertyFormModal property={property} onClose={() => setEditing(false)} />}
      {addingUnit && <UnitFormModal defaultPropertyId={property.id} onClose={() => setAddingUnit(false)} />}
      {editingUnit && <UnitFormModal unit={editingUnit} onClose={() => setEditingUnit(null)} />}
      <UnitDeleteDialog unit={deletingUnit} propertyName={property.name} onClose={() => setDeletingUnit(null)} />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete property?"
        consequence={`This permanently deletes ${property.name} and removes its manager assignments. A property that still has units, documents or expenses can't be deleted.`}
        confirmLabel="Delete property"
        destructive
        typeToConfirm={property.name}
        onConfirm={onDelete}
        busy={del.isPending}
        error={del.isError ? errorText(del.error) : null}
      />
    </>
  );
}
