import { describe, expect, it } from "vitest";
import { createLabel, labelError, newCategoryDefaultType } from "@/features/expenses/quickCreate";

const item = (key: string, label: string, archived = false) => ({ key, label, archived });
const types = [item("OPERATING", "CPA expense (deductible)"), item("CAPITAL", "Capital (depreciated)"), item("OLD", "Old", true), item("CUSTOM_1", "Pet costs")];

describe("createLabel", () => {
  it("offers the trimmed text, spaces collapsed", () => {
    expect(createLabel(types, "  New   thing ")).toBe("New thing");
  });
  it("not when nothing is typed, the list isn't loaded, or a label matches (any case)", () => {
    expect(createLabel(types, "   ")).toBeNull();
    expect(createLabel(undefined, "New")).toBeNull();
    expect(createLabel(types, "pet COSTS")).toBeNull();
    expect(createLabel(types, " Capital (depreciated) ")).toBeNull();
  });
  it("still offers a text that only partly matches", () => {
    expect(createLabel(types, "Pet")).toBe("Pet");
  });
});

describe("newCategoryDefaultType", () => {
  it("the type picked in the form", () => {
    expect(newCategoryDefaultType(types, "CAPITAL")).toBe("CAPITAL");
  });
  it("else the CPA deductible type", () => {
    expect(newCategoryDefaultType(types, "")).toBe("OPERATING");
    expect(newCategoryDefaultType(types, "OLD")).toBe("OPERATING");
    expect(newCategoryDefaultType(types, "GONE")).toBe("OPERATING");
  });
  it("else the first active type, or none", () => {
    expect(newCategoryDefaultType([item("OPERATING", "CPA", true), item("B", "B")], "")).toBe("B");
    expect(newCategoryDefaultType(undefined, "")).toBe("");
  });
});

describe("labelError", () => {
  it("60 characters at most", () => {
    expect(labelError("a".repeat(60))).toBe("");
    expect(labelError("a".repeat(61))).toBe("Keep it under 60 characters.");
  });
});
