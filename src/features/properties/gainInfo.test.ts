import { describe, expect, it } from "vitest";
import { gainInfo } from "@/features/properties/gainInfo";

describe("gainInfo", () => {
  it("shows a gain and a loss without a minus sign", () => {
    expect(gainInfo("14500.00", "3.5")).toEqual({ direction: "up", text: "$14,500.00 (3.5%)", spoken: "Up $14,500.00 (3.5%)" });
    expect(gainInfo("-8000.00", "-2.1")).toEqual({ direction: "down", text: "$8,000.00 (2.1%)", spoken: "Down $8,000.00 (2.1%)" });
  });
  it("is neutral for $0 and nothing for null", () => {
    expect(gainInfo("0.00", "0.0")).toEqual({ direction: "flat", text: "No change", spoken: "No change" });
    expect(gainInfo(null, null)).toBeNull();
  });
  it("leaves the percent out when the price is $0", () => {
    expect(gainInfo("250000.00", null)?.text).toBe("$250,000.00");
  });
});
