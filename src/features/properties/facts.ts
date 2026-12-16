/** Short texts for a property's details: the facts line, the beds / baths / sqft trio, occupancy and the building type name. */
import { plural, propertyTypeLabels, readableValue } from "@/lib/labels";
import type { BuildingType, Property } from "@/types/property";

/** 8712 → "8,712". */
export const formatCount = (n: number) => n.toLocaleString("en-US");

/** "2.0" → "2", "2.5" stays. */
const bathsText = (baths: string) => String(Number(baths));

/** Beds, baths and square feet that are set (0 beds counts as set), for the big numbers on the property page. */
export function homeStats(p: Pick<Property, "bedrooms" | "bathrooms" | "squareFeet">): { label: string; value: string }[] {
  const stats: { label: string; value: string }[] = [];
  if (p.bedrooms !== null) stats.push({ value: formatCount(p.bedrooms), label: p.bedrooms === 1 ? "bed" : "beds" });
  if (p.bathrooms !== null) stats.push({ value: bathsText(p.bathrooms), label: Number(p.bathrooms) === 1 ? "bath" : "baths" });
  if (p.squareFeet !== null) stats.push({ value: formatCount(p.squareFeet), label: "sqft" });
  return stats;
}

/** "Rensselaer" → "Rensselaer County"; "Orleans Parish" stays. */
const countyText = (county: string) => (/\b(county|parish|borough)\b/i.test(county) ? county : `${county} County`);

/** "2 beds · 2.5 baths · 3,150 sqft · built 1925 · Rensselaer County": only what is set; "" when nothing is. */
export function factsLine(p: Pick<Property, "bedrooms" | "bathrooms" | "squareFeet" | "yearBuilt" | "county">): string {
  const parts = homeStats(p).map((s) => `${s.value} ${s.label}`);
  if (p.yearBuilt !== null) parts.push(`built ${p.yearBuilt}`);
  if (p.county) parts.push(countyText(p.county));
  return parts.join(" · ");
}

/** "3 of 4 units occupied", or "No units yet". */
export function occupancyText(p: Pick<Property, "unitCount" | "occupiedUnitCount">): string {
  return p.unitCount === 0 ? "No units yet" : `${p.occupiedUnitCount} of ${plural(p.unitCount, "unit")} occupied`;
}

/** The label of a building type key; a readable fallback while the list loads or for a key it doesn't have. */
export function buildingTypeLabel(types: BuildingType[] | undefined, key: string): string {
  return types?.find((t) => t.key === key)?.label ?? readableValue(key);
}

/** The small tags of a property, in this order and only what is set: property type, building type, bedrooms. A building type named like the property type ("Mixed use") isn't repeated. */
export function propertyTags(p: Pick<Property, "propertyType" | "buildingType" | "bedrooms">, types: BuildingType[] | undefined): string[] {
  const tags = [propertyTypeLabels[p.propertyType]];
  if (p.buildingType) tags.push(buildingTypeLabel(types, p.buildingType));
  if (p.bedrooms !== null) tags.push(plural(p.bedrooms, "bed"));
  return [...new Set(tags)];
}

/** How many of the physical details are set (not the closing date or the money). */
export function detailsSet(p: Property): number {
  return [p.buildingType, p.yearBuilt, p.lotSizeSqft, p.county, p.taxParcelId, p.bedrooms, p.bathrooms, p.squareFeet].filter((v) => v !== null && v !== "").length;
}
