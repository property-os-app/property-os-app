import { describe, expect, it } from "vitest";
import { catalogLabel, filterOptions, formOptions } from "@/features/expenses/catalog";

const items = [
  { key: "REPAIRS", label: "Repairs & Maintenance", archived: false },
  { key: "OLD", label: "Old stuff", archived: true },
  { key: "SUPPLIES", label: "Supplies", archived: false },
];

describe("formOptions", () => {
  it("offers only active items, in list order", () => {
    expect(formOptions(items)).toEqual([
      { value: "REPAIRS", label: "Repairs & Maintenance" },
      { value: "SUPPLIES", label: "Supplies" },
    ]);
  });
  it("keeps the expense's own archived item, marked", () => {
    expect(formOptions(items, { key: "OLD", label: "Old stuff" }).at(-1)).toEqual({ value: "OLD", label: "Old stuff (archived)" });
  });
  it("doesn't repeat an active current item", () => {
    expect(formOptions(items, { key: "REPAIRS", label: "Repairs & Maintenance" })).toHaveLength(2);
  });
  it("adds the current item while the list loads", () => {
    expect(formOptions(undefined, { key: "OLD", label: "Old stuff" })).toEqual([{ value: "OLD", label: "Old stuff (archived)" }]);
  });
});

describe("filterOptions", () => {
  it("lists every item, archived ones marked", () => {
    expect(filterOptions(items).map((o) => o.label)).toEqual(["Repairs & Maintenance", "Old stuff (archived)", "Supplies"]);
    expect(filterOptions(undefined)).toEqual([]);
  });
});

describe("catalogLabel", () => {
  it("finds the label, or falls back to the key", () => {
    expect(catalogLabel(items, "SUPPLIES")).toBe("Supplies");
    expect(catalogLabel(items, "NEW")).toBe("NEW");
    expect(catalogLabel(undefined, "NEW")).toBe("NEW");
  });
});
