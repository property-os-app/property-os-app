import { describe, expect, it } from "vitest";
import { propertySorts } from "@/features/properties/propertySorts";

const MONEY = ["value", "gain", "purchasePrice"];

describe("propertySorts", () => {
  it("gives the Owner every sort, with the same keys in the table and the select", () => {
    const { sorts, options } = propertySorts(true);
    expect(Object.keys(sorts)).toEqual(["name", "purchaseDate", "value", "gain", "purchasePrice", "squareFeet", "yearBuilt", "units", "occupancy"]);
    expect(options.map((o) => o.key)).toEqual(Object.keys(sorts));
  });
  it("has no money sorts for a manager", () => {
    const { sorts, options } = propertySorts(false);
    for (const key of MONEY) {
      expect(sorts).not.toHaveProperty(key);
      expect(options.some((o) => o.key === key)).toBe(false);
    }
    expect(sorts).toHaveProperty("purchaseDate");
  });
});
