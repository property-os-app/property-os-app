import { PropertyCard } from "@/features/properties/PropertyCard";
import type { ByPropertyLayoutProps } from "@/features/tenants/byPropertyLayouts";

/** Design 1: the compact property card on the left with the units on the right (1280px and up), else the card on top. */
export function ByPropertyDesign1({ row, children }: ByPropertyLayoutProps) {
  return (
    <div className="grid grid-cols-1 items-start gap-5 *:min-w-0 xl:grid-cols-[20rem_minmax(0,1fr)] xl:gap-6">
      <div>
        <PropertyCard row={row} compact photoClassName="bg-surface-3" from="tenants" />
      </div>
      <div>{children}</div>
    </div>
  );
}
