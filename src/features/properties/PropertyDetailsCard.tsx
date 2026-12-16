import { CalendarCheck, CalendarDays, DoorOpen, Hash, House, Landmark, LandPlot, Map, Pencil, Plus, Ruler, Wallet } from "lucide-react";
import { Button, Num, Skeleton } from "@/components/atoms";
import { IconTile, IconTileGrid, SectionCard } from "@/components/molecules";
import { centsToAmount, formatCurrency, formatDate } from "@/lib/format";
import { CopyButton } from "@/features/shared/CopyButton";
import { buildingTypeLabel, detailsSet, formatCount, occupancyText } from "@/features/properties/facts";
import { useBuildingTypes } from "@/features/properties/hooks";
import { ZillowLink } from "@/features/properties/ZillowLink";
import type { Property } from "@/types/property";

/** Under this many details the card offers "Add details" instead of "Edit details". */
const FEW_DETAILS = 2;

export interface PropertyDetailsCardProps {
  property: Property;
  /** Rent of the active leases in cents; undefined while loading, null when it couldn't load. */
  rentCents: number | null | undefined;
  /** Owner: price per sqft and property tax show. Others get the closing date and the Zillow link here, because they have no Value card. */
  showMoney: boolean;
  /** Opens Edit property at Details; left out when the user can't edit. */
  onEdit?: () => void;
}

/** The property's details as icon tiles; a detail that isn't set has no tile. */
export function PropertyDetailsCard({ property: p, rentCents, showMoney, onEdit }: PropertyDetailsCardProps) {
  const types = useBuildingTypes();
  const few = detailsSet(p) < FEW_DETAILS;
  return (
    <SectionCard
      title="Details"
      action={
        <>
          {!showMoney && <ZillowLink property={p} />}
          {onEdit && !few && (
            <Button size="sm" className="max-md:h-11" icon={<Pencil size={14} strokeWidth={1.5} />} onClick={onEdit}>
              Edit details
            </Button>
          )}
        </>
      }
    >
      <IconTileGrid>
        {p.buildingType && <IconTile icon={<House strokeWidth={1.5} />} label="Building type" value={buildingTypeLabel(types.data, p.buildingType)} />}
        {p.yearBuilt !== null && <IconTile icon={<CalendarDays strokeWidth={1.5} />} label="Year built" value={`Built in ${p.yearBuilt}`} />}
        {p.lotSizeSqft !== null && <IconTile icon={<LandPlot strokeWidth={1.5} />} label="Lot size" value={`${formatCount(p.lotSizeSqft)} sqft`} />}
        {p.county && <IconTile icon={<Map strokeWidth={1.5} />} label="County" value={p.county} />}
        <IconTile icon={<DoorOpen strokeWidth={1.5} />} label="Occupancy" value={occupancyText(p)} />
        {rentCents !== null && (
          <IconTile
            icon={<Wallet strokeWidth={1.5} />}
            label="Monthly rent"
            value={rentCents === undefined ? <Skeleton className="h-5 w-24" /> : <Num>{formatCurrency(centsToAmount(rentCents))}</Num>}
            note="From active leases"
          />
        )}
        {p.taxParcelId && <IconTile icon={<Hash strokeWidth={1.5} />} label="Tax parcel ID" value={p.taxParcelId} action={<CopyButton text={p.taxParcelId} what="tax parcel ID" />} />}
        {!showMoney && p.purchaseDate && <IconTile icon={<CalendarCheck strokeWidth={1.5} />} label="Closing date" value={formatDate(p.purchaseDate)} />}
        {showMoney && p.valuePerSqft !== null && <IconTile icon={<Ruler strokeWidth={1.5} />} label="Value per sqft" value={<Num>{formatCurrency(p.valuePerSqft)}</Num>} />}
        {showMoney && p.annualPropertyTax !== null && <IconTile icon={<Landmark strokeWidth={1.5} />} label="Annual property tax" value={<Num>{formatCurrency(p.annualPropertyTax)}</Num>} />}
      </IconTileGrid>
      {onEdit && few && (
        <Button size="sm" variant="ghost" className="self-start text-success max-md:h-11" icon={<Plus size={14} strokeWidth={1.5} />} onClick={onEdit}>
          Add details
        </Button>
      )}
    </SectionCard>
  );
}
