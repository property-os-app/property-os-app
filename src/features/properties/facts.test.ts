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
  it("shows type, building type and beds, in that order and only when set", () => {
    expect(propertyTags({ propertyType: "RESIDENTIAL", buildingType: "MULTI_FAMILY", bedrooms: 2 }, types)).toEqual(["Residential", "Multi family", "2 beds"]);
    expect(propertyTags({ propertyType: "COMMERCIAL", buildingType: null, bedrooms: 1 }, types)).toEqual(["Commercial", "1 bed"]);
    expect(propertyTags({ propertyType: "RESIDENTIAL", buildingType: null, bedrooms: null }, types)).toEqual(["Residential"]);
  });
  it("doesn't say Mixed use twice", () => {
    expect(propertyTags({ propertyType: "MIXED_USE", buildingType: "MIXED_USE", bedrooms: 2 }, types)).toEqual(["Mixed use", "2 beds"]);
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
