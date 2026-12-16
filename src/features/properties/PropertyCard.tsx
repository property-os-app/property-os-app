import { useState, type ReactNode } from "react";
import { Building2 } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { Avatar, Badge, Bar, Caption, FitNumber, H3, Num, Overline, Skeleton, Small } from "@/components/atoms";
import { Card } from "@/components/molecules";
import { cn } from "@/lib/cn";
import { centsToAmount, formatCurrency, formatDate, formatPercent } from "@/lib/format";
import { factsLine } from "@/features/properties/facts";
import { Gain } from "@/features/properties/Gain";
import type { PropertyPageState } from "@/features/properties/PropertyDetailPage";
import { PropertyRowActions } from "@/features/properties/PropertyRowMenu";
import { PropertyTags } from "@/features/properties/PropertyTags";
import { formatAddress, propertyStatus, type UnitCounts } from "@/features/properties/stats";
import type { Property, PropertyManagerRef } from "@/types/property";

/** One property with everything the list computes for it. */
export interface PropertyRow {
  property: Property;
  /** Unit counts per status (from GET /units). The total shown is property.unitCount. */
  counts: UnitCounts;
  /** Occupancy %, null when there are no units. */
  occupancy: number | null;
  /** Monthly rent from ACTIVE leases, in cents. */
  rentCents: number;
}

/**
 * The cover photo (`photoUrl`, cover-cropped, alt = property name), or a neutral block with a building icon when there is
 * none or the image fails to load (e.g. a link that expired in a long-open tab).
 * `children` go on top (the card's tags, the property page's "Uploading..." overlay).
 */
export function PropertyImage({ property, className, children }: { property: Pick<Property, "name" | "photoUrl">; className?: string; children?: ReactNode }) {
  // Remember which URL failed, so a new URL (new photo or the next hour's link) gets a fresh try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const url = property.photoUrl && property.photoUrl !== failedUrl ? property.photoUrl : null;
  return (
    <div className={cn("relative overflow-hidden bg-surface-2", className)}>
      {url ? (
        <img src={url} alt={property.name} loading="lazy" decoding="async" className="absolute inset-0 size-full object-cover" onError={() => setFailedUrl(url)} />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center text-text-muted" aria-hidden>
          <Building2 size={32} strokeWidth={1.25} />
        </span>
      )}
      {children}
    </div>
  );
}

/** "Jordan Blake, Property Manager", "Jordan Blake +2" or a muted "No manager assigned". */
export function ManagerLine({ managers }: { managers: PropertyManagerRef[] }) {
  if (managers.length === 0) return <Caption>No manager assigned</Caption>;
  const [first] = managers;
  return (
    <span className="flex min-w-0 items-center gap-2" title={managers.map((m) => m.name).join(", ")}>
      <Avatar name={first.name} size={24} />
      <Small className="truncate">
        {managers.length === 1 ? `${first.name}, Property Manager` : `${first.name} +${managers.length - 1}`}
      </Small>
    </span>
  );
}

function Stat({ label, value, className }: { label: string; value: ReactNode; className?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <Overline>{label}</Overline>
      <Num className={cn("text-h3 font-bold text-text-primary", className)}>{typeof value === "string" ? <FitNumber>{value}</FitNumber> : value}</Num>
    </div>
  );
}

export interface PropertyCardProps {
  row: PropertyRow;
  /** The photo area on top (a neutral block without a photo). Off when no property in the list has one; always on when compact. */
  showPhoto?: boolean;
  /** Owner: current value, gain and purchase price. */
  showMoney?: boolean;
  onEdit?: (property: Property) => void;
  /** The tenants By property view: a shorter photo, and no value, purchase or footer lines. */
  compact?: boolean;
  /** Photo area classes: another height (a wide banner), or a placeholder colour that stands out on a panel. */
  photoClassName?: string;
  /** Where the property page's Back goes. */
  from?: PropertyPageState["from"];
}

/** Card of the Cards view, and `compact` in the tenants By property view. A link stretched over it opens /properties/:id; the Zillow icon and the ⋮ sit above it. */
export function PropertyCard({ row, showPhoto, showMoney, onEdit, compact, photoClassName, from = "properties" }: PropertyCardProps) {
  const { property, counts, occupancy, rentCents } = row;
  const navigate = useNavigate();
  const withPhoto = showPhoto || compact;
  const status = propertyStatus(counts);
  const facts = factsLine(property);
  const path = `/properties/${property.id}`;
  const state = { from } satisfies PropertyPageState;
  const { purchasePrice, purchaseDate, currentValue } = property;
  const bought = [
    showMoney && purchasePrice !== null && `Purchase price ${formatCurrency(purchasePrice)}`,
    purchaseDate && `Closing date ${formatDate(purchaseDate)}`,
  ].filter(Boolean);
  return (
    <Card padding="none" className="relative flex h-full flex-col transition-colors duration-fast hover:border-border-strong">
      {withPhoto && (
        <PropertyImage property={property} className={cn("shrink-0 rounded-t-card", compact ? "h-30" : "h-40", photoClassName)}>
          <span className="absolute inset-x-3 top-3 flex flex-wrap gap-1.5">
            <PropertyTags property={property} onPhoto />
          </span>
        </PropertyImage>
      )}
      <Link to={path} state={state} aria-label={`Open property ${property.name}`} className="absolute inset-0 rounded-card focus-visible:focus-ring" />
      <div className="pointer-events-none relative flex flex-1 flex-col gap-3.5 p-5">
        {!withPhoto && (
          <div className="-mb-1 flex flex-wrap gap-1.5">
            <PropertyTags property={property} />
          </div>
        )}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <H3 className="truncate">{property.name}</H3>
            <Small className="block truncate">{formatAddress(property)}</Small>
          </div>
          <Badge tone={status.tone}>{status.label}</Badge>
        </div>
        {facts && <Small className="-mt-2 block">{facts}</Small>}
        {/* One row of 4; 2 by 2 in a narrow card, so the full rent keeps a readable size. */}
        <div className="@container">
          <div className="grid grid-cols-2 gap-3 @[18rem]:grid-cols-[auto_auto_minmax(0,1fr)_auto]">
            <Stat label="Occupied" value={`${property.occupiedUnitCount}/${property.unitCount}`} />
            <Stat label="Occupancy" value={formatPercent(occupancy)} />
            <Stat label="Monthly rent" value={formatCurrency(centsToAmount(rentCents))} className="text-success" />
            <Stat label="Vacant" value={counts.VACANT} />
          </div>
        </div>
        <Bar value={occupancy ?? 0} />
        {!compact && ((showMoney && currentValue !== null) || bought.length > 0) && (
          <div className="flex flex-col gap-1">
            {showMoney && currentValue !== null && (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Small>
                  Value <Num className="text-h3 font-bold text-text-primary">{formatCurrency(currentValue)}</Num>
                </Small>
                <Gain chip change={property.valueChange} percent={property.valueChangePercent} />
              </div>
            )}
            {bought.length > 0 && <Caption className="tabular">{bought.join(" · ")}</Caption>}
          </div>
        )}
        {!compact && (
          <div className="mt-auto flex items-center justify-between gap-3 border-t border-border-subtle pt-3">
            <ManagerLine managers={property.managers} />
            <span className="pointer-events-auto relative">
              <PropertyRowActions property={property} onView={() => void navigate(path, { state })} onEdit={onEdit} />
            </span>
          </div>
        )}
      </div>
    </Card>
  );
}

/** Loading placeholder in the shape of a PropertyCard. */
export function PropertyCardSkeleton() {
  return (
    <Card padding="none">
      <div className="flex flex-col gap-3.5 p-5">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-4 w-64" />
        <div className="grid grid-cols-4 gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </div>
        <Skeleton className="h-2" />
        <Skeleton className="h-4 w-40" />
      </div>
    </Card>
  );
}
