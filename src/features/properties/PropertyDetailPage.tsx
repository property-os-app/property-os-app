import { useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { Building2, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Display, FitNumber, H1, Overline, Skeleton, Small } from "@/components/atoms";
import { Card, CardHeader, EmptyState, InlineError, KebabMenu, SectionCard, Tabs, toast, type MenuItem } from "@/components/molecules";
import { ConfirmDialog } from "@/components/organisms";
import { usePageNav, usePageTitle } from "@/app/pageTitle";
import { ApiError, errorText } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { plural } from "@/lib/labels";
import { useAuth } from "@/features/auth/authContext";
import { can } from "@/features/auth/permissions";
import { DocumentsPanel } from "@/features/documents/DocumentsPanel";
import { useDocuments } from "@/features/documents/hooks";
import { useLeases } from "@/features/leases/hooks";
import { useDeleteProperty, useProperty } from "@/features/properties/hooks";
import { homeStats } from "@/features/properties/facts";
import { PropertyImage } from "@/features/properties/PropertyCard";
import { PropertyDetailsCard } from "@/features/properties/PropertyDetailsCard";
import { usePropertyPhotoActions } from "@/features/properties/PropertyPhoto";
import { PropertyValueCard } from "@/features/properties/PropertyValueCard";
import { PropertyFormModal, type PropertyFormSection } from "@/features/properties/PropertyFormModal";
import { PropertyManagersCard } from "@/features/properties/PropertyManagersCard";
import { PropertyTags } from "@/features/properties/PropertyTags";
import { PropertyUnitsTable } from "@/features/properties/PropertyUnitsTable";
import { activeRentCentsByProperty, buildUnitRows, countUnits, formatAddress, needsAttention } from "@/features/properties/stats";
import { CopyButton } from "@/features/shared/CopyButton";
import { BackBreadcrumb } from "@/features/shared/DetailParts";
import { textLink } from "@/features/shared/linkClass";
import { useUnits } from "@/features/units/hooks";
import { useTabParam } from "@/features/shared/detailNav";
import { byPropertyCrumb } from "@/features/tenants/origin";
import type { UnitPageState } from "@/features/units/origin";
import { UnitDeleteDialog } from "@/features/units/UnitDeleteDialog";
import { UnitFormModal } from "@/features/units/UnitFormModal";
import { UnitRowMenu } from "@/features/units/UnitRowMenu";
import type { Property } from "@/types/property";
import type { Unit } from "@/types/unit";

type Tab = "overview" | "units" | "documents";
const TABS: Tab[] = ["overview", "units", "documents"];

/** Router state from the Properties list (cards and table) or the tenants By property view: back goes back in history, so its filters and search stay. */
export interface PropertyPageState {
  from?: "properties" | "tenants";
}

const propertiesCrumb = { label: "Properties", to: "/properties" };

/** [←] Properties (or Tenants, with `from: "tenants"`) › Current. Opened directly (no `from`), the arrow opens /properties. */
function PageTop({ current }: { current: ReactNode }) {
  const location = useLocation();
  const from = (location.state as PropertyPageState | null)?.from;
  usePageNav(from === "tenants" ? "tenants" : "properties");
  return <BackBreadcrumb parent={from === "tenants" ? byPropertyCrumb : propertiesCrumb} current={current} backInHistory={Boolean(from)} />;
}

/** Beds | baths | sqft in big numbers: only the ones that are set, nothing when none are. */
function HomeStats({ property }: { property: Property }) {
  const stats = homeStats(property);
  if (stats.length === 0) return null;
  return (
    <ul className="m-0 flex shrink-0 list-none divide-x divide-border-subtle p-0">
      {stats.map((s) => (
        <li key={s.label} className="flex flex-col px-5 first:pl-0 last:pr-0">
          <Display as="span" className="max-md:text-h1">
            {s.value}
          </Display>
          <Small>{s.label}</Small>
        </li>
      ))}
    </ul>
  );
}

/**
 * The main line of the header card. With a value (Owner): the current value, or the purchase price, is the big number and the
 * name and address sit under it. Without one, and for managers (the API gives them null): the name is the big line.
 */
function Headline({ property }: { property: Property }) {
  const value = property.currentValue ?? property.purchasePrice;
  const address = formatAddress(property);
  return (
    <div className="flex min-w-0 flex-1 flex-col">
      {value !== null && (
        <div className="mb-3 flex flex-col gap-1">
          <Overline>{property.currentValue !== null ? "Current value" : "Purchase price"}</Overline>
          <Display className="md:text-hero">
            <FitNumber>{formatCurrency(value)}</FitNumber>
          </Display>
        </div>
      )}
      <H1 className={value === null ? "break-words md:text-display" : "break-words"}>{property.name}</H1>
      <div className="mt-1 flex items-center gap-1">
        <Small>{address}</Small>
        <CopyButton text={address} what="address" />
      </div>
    </div>
  );
}

/** /properties/:id: photo (when there is one), actions, value / name / address with beds, baths and sqft, then the Overview, Units and Documents tabs. */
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
          <div className="flex flex-col gap-3">
            <Skeleton className="h-10 w-64 max-w-full" />
            <Skeleton className="h-7 w-48 max-w-full" />
            <Skeleton className="h-4 w-96 max-w-full" />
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
  // null = closed; "basics" = opened at the top.
  const [editing, setEditing] = useState<PropertyFormSection | "basics" | null>(null);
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

  const canEdit = can(user, "property.edit");
  const showMoney = can(user, "property.value");
  const photo = usePropertyPhotoActions(property);
  const menu: MenuItem[] = canEdit ? [...photo.items] : [];
  if (can(user, "property.delete")) {
    menu.push({
      label: "Delete property",
      icon: <Trash2 strokeWidth={1.5} />,
      destructive: true,
      onSelect: () => {
        del.reset();
        setDeleting(true);
      },
    });
  }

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

      <Card padding="none" className="overflow-clip">
        {property.photoUrl && (
          <PropertyImage property={property} className="h-48 w-full md:h-80">
            {photo.uploading && (
              <span role="status" className="absolute inset-0 flex items-center justify-center bg-surface-1/80 text-small font-semibold text-text-primary">
                Uploading...
              </span>
            )}
          </PropertyImage>
        )}
        <div className="flex flex-col gap-5 p-6">
          {/* Phones: the ⋮ stays up next to the tags; the buttons take their own line and fill it (44px). */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              <PropertyTags property={property} />
              {photo.uploading && !property.photoUrl && (
                <Small role="status">Uploading photo...</Small>
              )}
            </div>
            {(canEdit || canAddUnit) && (
              <div className="flex flex-wrap items-center gap-2 max-md:order-2 max-md:w-full">
                {canEdit && (
                  <Button className="max-md:h-11 max-md:flex-1" icon={<Pencil size={16} strokeWidth={1.5} />} onClick={() => setEditing("basics")}>
                    Edit property
                  </Button>
                )}
                {canAddUnit && (
                  <Button variant="primary" className="max-md:h-11 max-md:flex-1" icon={<Plus size={16} strokeWidth={1.5} />} onClick={() => setAddingUnit(true)}>
                    Add unit
                  </Button>
                )}
              </div>
            )}
            {menu.length > 0 && <KebabMenu label="Property actions" items={menu} className="max-md:order-1" />}
          </div>
          <div className="flex gap-x-8 gap-y-5 max-md:flex-col md:items-end md:justify-between">
            <Headline property={property} />
            <HomeStats property={property} />
          </div>
        </div>
        <div className="px-6 pb-6">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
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
          <PropertyDetailsCard
            property={property}
            rentCents={leases.isError ? null : leases.isPending ? undefined : rentCents}
            showMoney={showMoney}
            onEdit={canEdit ? () => setEditing("details") : undefined}
          />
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
            {showMoney && <PropertyValueCard property={property} onEdit={() => setEditing("value")} />}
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

      {editing && <PropertyFormModal property={property} section={editing === "basics" ? undefined : editing} onClose={() => setEditing(null)} />}
      {photo.elements}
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
