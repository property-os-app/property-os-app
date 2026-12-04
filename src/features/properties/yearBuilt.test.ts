import { describe, expect, it } from "vitest";
import { maxYearBuilt, yearBuiltError, yearBuiltValue } from "@/features/properties/yearBuilt";

const today = "2026-12-05";

describe("year built", () => {
  it("allows empty, and whole years from 1600 to this year + 5", () => {
    expect(maxYearBuilt(today)).toBe(2031);
    expect(yearBuiltError("", today)).toBeNull();
    expect(yearBuiltError(" 1998 ", today)).toBeNull();
    expect(yearBuiltError("1600", today)).toBeNull();
    expect(yearBuiltError("2031", today)).toBeNull();
  });

  it("refuses other years, decimals and text", () => {
    const msg = "Use a whole year from 1600 to 2031.";
    expect(yearBuiltError("1599", today)).toBe(msg);
    expect(yearBuiltError("2032", today)).toBe(msg);
    expect(yearBuiltError("1998.5", today)).toBe(msg);
    expect(yearBuiltError("98", today)).toBe(msg);
    expect(yearBuiltError("abcd", today)).toBe(msg);
  });

  it("empty is null, otherwise a number", () => {
    expect(yearBuiltValue(" ")).toBeNull();
    expect(yearBuiltValue("1998")).toBe(1998);
  });
});
