import { describe, expect, it } from "vitest";
import { depositCapWarning, isNewYork, monthlyRentCents } from "@/features/leases/depositCap";

const base = { state: "NY", rent: 1200, frequency: "MONTHLY" as const, deposit: 1200, petDeposit: "" as const };

describe("isNewYork", () => {
  it("NY or New York, trimmed, any case", () => {
    expect(isNewYork(" ny ")).toBe(true);
    expect(isNewYork("NEW YORK")).toBe(true);
    expect(isNewYork("NJ")).toBe(false);
    expect(isNewYork(null)).toBe(false);
  });
});

describe("monthlyRentCents", () => {
  it("rent × payments per year ÷ 12, rounded half up", () => {
    expect(monthlyRentCents(120000, "MONTHLY")).toBe(120000);
    expect(monthlyRentCents(30000, "WEEKLY")).toBe(130000);
    expect(monthlyRentCents(100001, "BIWEEKLY")).toBe(216669); // 2,600,026 / 12 = 216,668.83
    expect(monthlyRentCents(1, "QUARTERLY")).toBe(0); // 4 / 12 = 0.33
    expect(monthlyRentCents(3, "WEEKLY")).toBe(13); // 156 / 12 = 13
    expect(monthlyRentCents(15, "QUARTERLY")).toBe(5);
    expect(monthlyRentCents(3, "BIWEEKLY")).toBe(7); // 78 / 12 = 6.5 → 7
  });
});

describe("depositCapWarning", () => {
  it("warns when security + pet is above one month's rent, with the server's wording", () => {
    expect(depositCapWarning({ ...base, deposit: 1200, petDeposit: 300 })).toBe(
      "Security + pet deposit ($1,500.00) is more than one month's rent ($1,200.00). New York caps total deposits at one month's rent.",
    );
  });

  it("no warning at exactly one month, outside New York, or without rent", () => {
    expect(depositCapWarning(base)).toBeNull();
    expect(depositCapWarning({ ...base, state: "NJ", deposit: 5000 })).toBeNull();
    expect(depositCapWarning({ ...base, rent: "", deposit: 5000 })).toBeNull();
  });

  it("uses the monthly equivalent for other frequencies; a missing deposit counts as 0", () => {
    expect(depositCapWarning({ ...base, rent: 300, frequency: "WEEKLY", deposit: 1300 })).toBeNull();
    expect(depositCapWarning({ ...base, rent: 300, frequency: "WEEKLY", deposit: "", petDeposit: 1300.01 })).toMatch(/\(\$1,300\.01\).*\(\$1,300\.00\)/);
  });
});
