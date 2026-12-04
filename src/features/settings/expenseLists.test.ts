import { describe, expect, it } from "vitest";
import { alreadyExists, findByLabel, isCategory, moveKey, orderByKeys, suggestsArchive, usageText } from "@/features/settings/expenseLists";

describe("moveKey", () => {
  const all = ["A", "X", "B", "C"]; // X archived
  it("swaps with the visible neighbour, keeping hidden ones in place", () => {
    expect(moveKey(all, ["A", "B", "C"], "B", "up")).toEqual(["B", "X", "A", "C"]);
    expect(moveKey(all, ["A", "B", "C"], "B", "down")).toEqual(["A", "X", "C", "B"]);
  });
  it("moves next to an archived item when it is shown", () => {
    expect(moveKey(all, all, "B", "up")).toEqual(["A", "B", "X", "C"]);
  });
  it("returns null at the ends or for an unknown key", () => {
    expect(moveKey(all, ["A", "B", "C"], "A", "up")).toBeNull();
    expect(moveKey(all, ["A", "B", "C"], "C", "down")).toBeNull();
    expect(moveKey(all, ["A", "B", "C"], "Z", "up")).toBeNull();
  });
  it("always sends every key exactly once", () => {
    const next = moveKey(all, all, "C", "up")!;
    expect([...next].sort()).toEqual([...all].sort());
  });
});

describe("orderByKeys", () => {
  it("orders items by the keys and keeps unknown items at the end", () => {
    const items = [{ key: "A" }, { key: "B" }, { key: "C" }];
    expect(orderByKeys(items, ["C", "A"]).map((i) => i.key)).toEqual(["C", "A", "B"]);
  });
});

describe("texts", () => {
  it("usageText", () => {
    expect(usageText(0)).toBe("Not used yet");
    expect(usageText(1)).toBe("Used by 1 expense");
    expect(usageText(27)).toBe("Used by 27 expenses");
  });
  it("suggestsArchive", () => {
    expect(suggestsArchive('Expense category "Pest" is used by 3 expense(s), so it can\'t be deleted. Archive it instead.')).toBe(true);
    expect(suggestsArchive("Expense category OLD not found")).toBe(false);
  });
});

describe("adding from the expense form", () => {
  it("alreadyExists reads the 409 label clash, archived or not", () => {
    expect(alreadyExists('An expense category named "Pest control" already exists.')).toEqual({ archived: false });
    expect(alreadyExists('An expense type named "Legal" already exists (archived). Unarchive it instead.')).toEqual({ archived: true });
    expect(alreadyExists('"Repairs" is a built-in expense type, so its taxDeductible can not change. Add a type instead.')).toBeNull();
  });

  it("findByLabel ignores case and surrounding spaces", () => {
    const items = [
      { key: "PEST_CONTROL", label: "Pest control" },
      { key: "LEGAL", label: "Legal" },
    ];
    expect(findByLabel(items, "  pest CONTROL ")?.key).toBe("PEST_CONTROL");
    expect(findByLabel(items, "Pest")).toBeUndefined();
    expect(findByLabel(undefined, "Legal")).toBeUndefined();
  });

  it("isCategory tells a category from a type", () => {
    const base = { key: "K", label: "L", builtIn: false, archived: false, expenseCount: 0 };
    expect(isCategory({ ...base, defaultType: "OPERATING" })).toBe(true);
    expect(isCategory({ ...base, taxDeductible: true })).toBe(false);
  });
});
