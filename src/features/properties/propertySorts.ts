/** The sorts of the Properties list (in the browser, `useClientTable`): keys are also the ?sort= values ("value-desc"). Empty values sort last both ways. */
import type { SortColumn } from "@/lib/useClientTable";
import type { PropertyRow } from "@/features/properties/PropertyCard";
import type { SortOption } from "@/features/shared/MobileFilters";

type Sort = SortOption & { value: SortColumn<PropertyRow>["value"]; ownerOnly?: boolean };

const SORTS: Sort[] = [
  { key: "name", label: "Name", kind: "text", value: (r) => r.property.name },
  { key: "purchaseDate", label: "Closing date", kind: "date", directions: ["oldest first", "newest first"], value: (r) => r.property.purchaseDate },
  { key: "value", label: "Current value", kind: "money", value: (r) => r.property.currentValue, ownerOnly: true },
  { key: "gain", label: "Gain", kind: "money", value: (r) => r.property.valueChange, ownerOnly: true },
  { key: "purchasePrice", label: "Purchase price", kind: "money", value: (r) => r.property.purchasePrice, ownerOnly: true },
  { key: "squareFeet", label: "Square feet", kind: "number", value: (r) => r.property.squareFeet },
  { key: "yearBuilt", label: "Year built", kind: "number", value: (r) => r.property.yearBuilt },
  { key: "units", label: "Units", kind: "number", value: (r) => r.property.unitCount },
  { key: "occupancy", label: "Occupancy", kind: "number", value: (r) => r.occupancy },
];

function pick(showMoney: boolean) {
  const list = SORTS.filter((s) => showMoney || !s.ownerOnly);
  return {
    sorts: Object.fromEntries(list.map((s) => [s.key, { kind: s.kind, value: s.value }])) as Record<string, SortColumn<PropertyRow>>,
    options: list.map(({ key, label, kind, directions }): SortOption => ({ key, label, kind, directions })),
  };
}

const owner = pick(true);
const manager = pick(false);

/** `sorts` for useClientTable and `options` for SortSelect. Without `showMoney` (a manager) the money sorts don't exist, so one in the URL is ignored. */
export const propertySorts = (showMoney: boolean) => (showMoney ? owner : manager);
