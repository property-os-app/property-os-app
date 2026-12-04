import { describe, expect, it } from "vitest";
import { computedAmountCents, formatHours, hoursRateCents, hoursRateLine, hoursToHundredths } from "@/features/expenses/hoursRate";

describe("hoursToHundredths", () => {
  it("reads hours with up to 2 decimals", () => {
    expect(hoursToHundredths("1.75")).toBe(175);
    expect(hoursToHundredths("2")).toBe(200);
    expect(hoursToHundredths(".5")).toBe(50);
    expect(hoursToHundredths(" 3.1 ")).toBe(310);
  });
  it("refuses empty, 3 decimals and text", () => {
    for (const v of ["", ".", "1.234", "abc", "-1", null, undefined]) expect(hoursToHundredths(v)).toBeNull();
  });
  it("formats like the API", () => {
    expect(formatHours(175)).toBe("1.75");
    expect(formatHours(5)).toBe("0.05");
  });
});

describe("hours × rate", () => {
  it("1.75 h × $30.00 = $52.50", () => {
    expect(hoursRateCents(175, 3000)).toBe(5250);
    expect(hoursRateLine("1.75", 30)).toBe("1.75 h × $30.00 = $52.50");
  });
  it("rounds half up to the cent", () => {
    // 0.33 × 10.05 = 3.3165 -> 3.32; 0.5 × 0.01 = 0.005 -> 0.01; 0.25 × 0.01 = 0.0025 -> 0.00
    expect(hoursRateCents(33, 1005)).toBe(332);
    expect(hoursRateCents(50, 1)).toBe(1);
    expect(hoursRateCents(25, 1)).toBe(0);
  });
  it("stays exact for the largest values", () => {
    expect(hoursRateCents(999_999, 999_999_999_999)).toBe(Number((999_999n * 999_999_999_999n + 50n) / 100n));
  });
  it("needs both values above 0", () => {
    expect(computedAmountCents("", 30)).toBeNull();
    expect(computedAmountCents("1.5", "")).toBeNull();
    expect(computedAmountCents("0", 30)).toBeNull();
    expect(computedAmountCents("2", 0)).toBeNull();
    expect(hoursRateLine("2", "")).toBeNull();
  });
  it("takes the rate as a money string too", () => {
    expect(computedAmountCents("1.5", "45.50")).toBe(6825);
    expect(hoursRateLine("10", "1250")).toBe("10.00 h × $1,250.00 = $12,500.00");
  });
});
