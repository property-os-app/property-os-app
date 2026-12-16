import { describe, expect, it } from "vitest";
import { makePropertySchema, propertyCreateBody, propertyFormDefaults, propertyUpdateBody, type PropertyFormInput } from "@/features/properties/propertyForm";
import type { Property } from "@/types/property";

const TODAY = "2026-12-16";

const full: Property = {
  id: "p1", name: "Willow Park", street: "310 Willow Park Ave", city: "Troy", state: "NY", zip: "12180", propertyType: "MIXED_USE",
  purchasePrice: "650000.00", purchaseDate: "2023-09-07", currentValue: "742500.00", currentValueAsOf: "2026-11-30", annualPropertyTax: "14820.36",
  squareFeet: 3150, lotSizeSqft: 8712, county: "Rensselaer", buildingType: "MIXED_USE", bedrooms: 2, bathrooms: "2.0", taxParcelId: "101.47-3-12",
  zillowUrl: "https://www.zillow.com/homedetails/1", description: "Office", yearBuilt: 1925, valueChange: "92500.00", valueChangePercent: "14.2", valuePerSqft: "235.71",
  createdAt: "", updatedAt: "", unitCount: 2, occupiedUnitCount: 1, managers: [], photoUrl: null,
};
/** The same property as a manager gets it. */
const asManager: Property = { ...full, purchasePrice: null, currentValue: null, currentValueAsOf: null, annualPropertyTax: null, valueChange: null, valueChangePercent: null, valuePerSqft: null };
const MONEY_KEYS = ["purchasePrice", "currentValue", "currentValueAsOf", "annualPropertyTax"];

const parse = (input: PropertyFormInput, original?: Property) => makePropertySchema(original, TODAY).parse(input);
const edit = (change: Partial<PropertyFormInput>, p = full, money = true) => propertyUpdateBody(parse({ ...propertyFormDefaults(p), ...change }, p), p, { money });
const errorOf = (change: Partial<PropertyFormInput>) => makePropertySchema(full, TODAY).safeParse({ ...propertyFormDefaults(full), ...change }).error?.issues[0]?.path[0];

describe("propertyUpdateBody", () => {
  it("is empty when nothing changed", () => {
    expect(edit({})).toEqual({});
    expect(edit({}, asManager, false)).toEqual({});
  });
  it("sends changed fields, and null for cleared ones", () => {
    expect(edit({ squareFeet: "3,200", bathrooms: "2.5", county: " ", zillowUrl: "", purchasePrice: "", purchaseDate: "" })).toEqual({
      squareFeet: 3200, bathrooms: 2.5, county: null, zillowUrl: null, purchasePrice: null, purchaseDate: null,
    });
  });
  it("treats 0 as a value, not as empty", () => {
    expect(edit({ bedrooms: "0", purchasePrice: 0 })).toEqual({ bedrooms: 0, purchasePrice: 0 });
  });
  it("sends the as-of date only when the user changed it and there is a value", () => {
    expect(edit({ currentValue: 800000 })).toEqual({ currentValue: 800000 });
    expect(edit({ currentValue: 800000, currentValueAsOf: "" })).toEqual({ currentValue: 800000 });
    expect(edit({ currentValueAsOf: "2026-12-01" })).toEqual({ currentValueAsOf: "2026-12-01" });
    expect(edit({ currentValue: "", currentValueAsOf: "2026-12-01" })).toEqual({ currentValue: null });
  });
  it("never has an Owner-only key for a manager", () => {
    const body = edit({ county: "Albany", purchaseDate: "2023-09-08", purchasePrice: 1, currentValue: 2, currentValueAsOf: "2026-12-01", annualPropertyTax: 3 }, asManager, false);
    expect(body).toEqual({ county: "Albany", purchaseDate: "2023-09-08" });
    for (const key of MONEY_KEYS) expect(key in body).toBe(false);
  });
});

describe("propertyCreateBody", () => {
  const typed = { ...propertyFormDefaults(), name: "A", street: "1 Main St", city: "Troy", state: "ny", zip: "12180", propertyType: "RESIDENTIAL", purchasePrice: 400000, purchaseDate: "2024-01-02" };
  it("sends the new names and leaves empty fields out", () => {
    expect(propertyCreateBody(parse(typed), { money: true })).toEqual({
      name: "A", street: "1 Main St", city: "Troy", state: "NY", zip: "12180", propertyType: "RESIDENTIAL", purchasePrice: 400000, purchaseDate: "2024-01-02",
    });
    expect(propertyCreateBody(parse({ ...typed, purchasePrice: "", purchaseDate: "" }), { money: true })).not.toHaveProperty("purchasePrice");
  });
  it("leaves the price out for a manager", () => {
    expect(propertyCreateBody(parse(typed), { money: false })).not.toHaveProperty("purchasePrice");
  });
});

describe("makePropertySchema", () => {
  it("refuses what the backend refuses", () => {
    expect(errorOf({ squareFeet: "0" })).toBe("squareFeet");
    expect(errorOf({ bedrooms: "1.5" })).toBe("bedrooms");
    expect(errorOf({ bathrooms: "2.3" })).toBe("bathrooms");
    expect(errorOf({ zillowUrl: "http://www.zillow.com/x" })).toBe("zillowUrl");
    expect(errorOf({ purchaseDate: "2026-12-17" })).toBe("purchaseDate");
    expect(errorOf({ currentValueAsOf: "2026-12-17" })).toBe("currentValueAsOf");
    expect(errorOf({ purchaseDate: TODAY })).toBeUndefined();
  });
});
