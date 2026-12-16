/** Types for the properties endpoints. Source: ../property-os-api/docs/frontend-handoff/API.md sections 2 and 4 ("Property"). */

export type PropertyType = "RESIDENTIAL" | "COMMERCIAL" | "MIXED_USE";

/** One manager embedded in a Property: no email (use GET /properties/:id/managers for emails). */
export interface PropertyManagerRef {
  id: string;
  name: string;
}

/** Every Property endpoint (GET list and one, POST, PATCH, DELETE). Units are not embedded; unitCount and managers are. */
export interface Property {
  id: string;
  name: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  propertyType: PropertyType;
  /** A key from GET /properties/building-types. Separate from propertyType. */
  buildingType: string | null;
  /** Owner only (null for a manager). Money string with 2 decimals, e.g. "400000.00"; may be "0.00". */
  purchasePrice: string | null;
  /** The closing date, "YYYY-MM-DD". Managers see it too. */
  purchaseDate: string | null;
  /** Owner only. */
  currentValue: string | null;
  /** Owner only. "YYYY-MM-DD": when currentValue was last set. */
  currentValueAsOf: string | null;
  /** Owner only, computed: currentValue - purchasePrice. Can be negative. */
  valueChange: string | null;
  /** Owner only, computed: 1 decimal ("28.1", "-15.0"); also null when the price is "0.00". */
  valueChangePercent: string | null;
  /** Owner only, computed: currentValue / squareFeet. */
  valuePerSqft: string | null;
  /** Owner only. */
  annualPropertyTax: string | null;
  squareFeet: number | null;
  lotSizeSqft: number | null;
  bedrooms: number | null;
  /** 1 decimal, e.g. "2.5". Sent as a number. */
  bathrooms: string | null;
  county: string | null;
  taxParcelId: string | null;
  /** An https:// link, or null. */
  zillowUrl: string | null;
  description: string | null;
  /** A whole year (e.g. 1998), or null when not set. */
  yearBuilt: number | null;
  /** ISO timestamp. */
  createdAt: string;
  /** ISO timestamp. */
  updatedAt: string;
  /** All units of the property. */
  unitCount: number;
  /** Units with status OCCUPIED. */
  occupiedUnitCount: number;
  /** Oldest assignment first; [] when none. */
  managers: PropertyManagerRef[];
  /** Signed link to the cover photo, or null. Changes every UTC hour: use it directly in <img src>, never save it. */
  photoUrl: string | null;
}

/** The optional detail fields of POST and PATCH; null clears one on PATCH. Anyone who may edit the property can send them. */
export interface PropertyDetailFields {
  purchaseDate?: string | null;
  squareFeet?: number | null;
  lotSizeSqft?: number | null;
  county?: string | null;
  buildingType?: string | null;
  bedrooms?: number | null;
  /** 0 to 100 in steps of 0.5. */
  bathrooms?: number | null;
  /** A whole year from 1600 to this year + 5 (UTC). */
  yearBuilt?: number | null;
  taxParcelId?: string | null;
  zillowUrl?: string | null;
}

/** Owner only: a manager sending any of these keys, even null, gets a 403. Money is a JSON number (max 2 decimals). */
export interface PropertyMoneyFields {
  purchasePrice?: number | null;
  currentValue?: number | null;
  /** Left out: the server sets today (UTC) when currentValue changes. Needs a currentValue. */
  currentValueAsOf?: string | null;
  annualPropertyTax?: number | null;
}

/** POST /properties body. */
export interface PropertyCreateBody extends PropertyDetailFields, PropertyMoneyFields {
  name: string;
  street: string;
  city: string;
  state: string;
  zip: string;
  propertyType: PropertyType;
  description?: string;
  /** Create only; each must be an existing PROPERTY_MANAGER. */
  managerIds?: string[];
}

/** PATCH /properties/:id body: any subset. description, the details and the money fields may be null (clears them). managerIds is not accepted. */
export type PropertyUpdateBody = Partial<Omit<PropertyCreateBody, "managerIds" | "description">> & {
  description?: string | null;
};

/** GET /properties/building-types: a fixed list in display order. */
export interface BuildingType {
  key: string;
  label: string;
}

/** GET /properties/value-summary (Owner only). The totals only count properties with both a purchase price and a current value. */
export interface PropertyValueSummary {
  propertyCount: number;
  withValueCount: number;
  withoutValueCount: number;
  totalPurchasePrice: string;
  totalCurrentValue: string;
  totalValueChange: string;
  /** 1 decimal; null when totalPurchasePrice is "0.00". */
  valueChangePercent: string | null;
}
