import { PropertyCard } from "@/features/properties/PropertyCard";
import type { ByPropertyLayoutProps } from "@/features/tenants/byPropertyLayouts";

/** Design 2: the full property card of the Properties page across the panel, its photo as a wide banner (none without a photo: the card starts with the tags), and the units below it. */
export function ByPropertyDesign2({ row, showMoney, onEditProperty, children }: ByPropertyLayoutProps) {
  return (
    <div className="flex min-w-0 flex-col gap-5 md:gap-6">
      <div>
        <PropertyCard row={row} showPhoto={row.property.photoUrl !== null} showMoney={showMoney} onEdit={onEditProperty} photoClassName="h-40 bg-surface-3 md:h-50" from="tenants" />
      </div>
      <div>{children}</div>
    </div>
  );
}
