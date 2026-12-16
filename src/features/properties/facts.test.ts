import { describe, expect, it } from "vitest";
import { buildingTypeLabel, factsLine, homeStats, occupancyText, propertyTags } from "@/features/properties/facts";

const none = { bedrooms: null, bathrooms: null, squareFeet: null, yearBuilt: null, county: null };

describe("factsLine", () => {
  it("joins what is set", () => {
    expect(factsLine({ bedrooms: 2, bathrooms: "2.5", squareFeet: 3150, yearBuilt: 1925, county: "Rensselaer" })).toBe("2 beds · 2.5 baths · 3,150 sqft · built 1925 · Rensselaer County");
    expect(factsLine({ ...none, bedrooms: 1, bathrooms: "1.0" })).toBe("1 bed · 1 bath");
    expect(factsLine({ ...none, county: "Orleans Parish" })).toBe("Orleans Parish");
    expect(factsLine(none)).toBe("");
  });
  it("keeps 0 beds: a studio is not an empty value", () => {
    expect(homeStats({ bedrooms: 0, bathrooms: null, squareFeet: null })).toEqual([{ value: "0", label: "beds" }]);
  });
});

describe("propertyTags", () => {
  const types = [{ key: "MULTI_FAMILY", label: "Multi family" }, { key: "MIXED_USE", label: "Mixed use" }];
  it("shows type and building type, only when set", () => {
    expect(propertyTags({ propertyType: "RESIDENTIAL", buildingType: "MULTI_FAMILY" }, types)).toEqual(["Residential", "Multi family"]);
    expect(propertyTags({ propertyType: "COMMERCIAL", buildingType: null }, types)).toEqual(["Commercial"]);
  });
  it("never shows beds: those belong to the units", () => {
    const home = { propertyType: "RESIDENTIAL" as const, buildingType: null, bedrooms: 2 };
    expect(propertyTags(home, types)).toEqual(["Residential"]);
  });
  it("doesn't say Mixed use twice", () => {
    expect(propertyTags({ propertyType: "MIXED_USE", buildingType: "MIXED_USE" }, types)).toEqual(["Mixed use"]);
  });
});

describe("occupancyText and buildingTypeLabel", () => {
  it("reads naturally", () => {
    expect(occupancyText({ unitCount: 4, occupiedUnitCount: 3 })).toBe("3 of 4 units occupied");
    expect(occupancyText({ unitCount: 1, occupiedUnitCount: 1 })).toBe("1 of 1 unit occupied");
    expect(occupancyText({ unitCount: 0, occupiedUnitCount: 0 })).toBe("No units yet");
  });
  it("falls back to a readable key", () => {
    expect(buildingTypeLabel([{ key: "CONDO", label: "Condo" }], "CONDO")).toBe("Condo");
    expect(buildingTypeLabel(undefined, "SINGLE_FAMILY")).toBe("Single family");
  });
});
