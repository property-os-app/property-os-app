import { describe, expect, it } from "vitest";
import { moveKey, orderByKeys, suggestsArchive, usageText } from "@/features/settings/expenseLists";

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
