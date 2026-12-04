import { describe, expect, it } from "vitest";
import {
  canShift,
  currentPeriod,
  daysInMonth,
  isCurrentPeriod,
  monthsInRange,
  averageMonths,
  averagePerMonth,
  periodLabel,
  periodRange,
  rangeText,
  setCustom,
  shiftPeriod,
  shownKind,
  switchPeriod,
  type PeriodFilters,
} from "@/features/expenses/period";

const TODAY = "2026-11-15";
const f = (p: Partial<PeriodFilters> = {}): PeriodFilters => ({ period: "year", year: "", month: "", from: "", to: "", ...p });

describe("period range and label", () => {
  it("defaults to this whole year", () => {
    expect(periodRange(f(), TODAY)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
    expect(periodLabel(f(), TODAY)).toBe("2026");
    expect(isCurrentPeriod(f(), TODAY)).toBe(true);
  });

  it("uses a valid ?year= and ignores a future or too old one", () => {
    expect(periodRange(f({ year: "2024" }), TODAY)).toEqual({ from: "2024-01-01", to: "2024-12-31" });
    expect(periodLabel(f({ year: "2027" }), TODAY)).toBe("2026");
    expect(periodLabel(f({ year: "1999" }), TODAY)).toBe("2026");
  });

  it("gives a whole month, leap years counted", () => {
    expect(periodRange(f({ period: "month" }), TODAY)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(periodRange(f({ period: "month", month: "2024-02" }), TODAY)).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(periodRange(f({ period: "month", month: "2025-02" }), TODAY)).toEqual({ from: "2025-02-01", to: "2025-02-28" });
    expect(periodLabel(f({ period: "month", month: "2026-03" }), TODAY)).toBe("Mar 2026");
    expect(periodLabel(f({ period: "month", month: "2026-12" }), TODAY)).toBe("Nov 2026");
    expect(daysInMonth(1900, 2)).toBe(28);
    expect(daysInMonth(2000, 2)).toBe(29);
  });

  it("orders a custom range and falls back to the year when it is incomplete", () => {
    expect(periodRange(f({ period: "custom", from: "2026-11-28", to: "2026-10-01" }), TODAY)).toEqual({ from: "2026-10-01", to: "2026-11-28" });
    expect(periodLabel(f({ period: "custom", from: "2026-10-01", to: "2026-11-28" }), TODAY)).toBe("Oct 1 – Nov 28, 2026");
    expect(rangeText({ from: "2025-12-01", to: "2026-01-31" })).toBe("Dec 1, 2025 – Jan 31, 2026");
    expect(shownKind(f({ period: "custom", from: "2026-10-01" }))).toBe("year");
    expect(isCurrentPeriod(f({ period: "custom", from: "2026-10-01", to: "2026-10-02" }), TODAY)).toBe(false);
  });
});

describe("arrows", () => {
  it("moves a year and writes the current one as empty", () => {
    expect(shiftPeriod(f(), -1, TODAY)).toEqual({ year: "2025" });
    expect(shiftPeriod(f({ year: "2025" }), 1, TODAY)).toEqual({ year: "" });
    expect(canShift(f(), 1, TODAY)).toBe(false);
    expect(canShift(f({ year: "2000" }), -1, TODAY)).toBe(false);
  });

  it("moves a month across years", () => {
    expect(shiftPeriod(f({ period: "month", month: "2026-01" }), -1, TODAY)).toEqual({ month: "2025-12" });
    expect(shiftPeriod(f({ period: "month", month: "2026-10" }), 1, TODAY)).toEqual({ month: "" });
    expect(canShift(f({ period: "month" }), 1, TODAY)).toBe(false);
    expect(canShift(f({ period: "month", month: "2000-01" }), -1, TODAY)).toBe(false);
  });

  it("never moves a custom range; the middle button goes back to the current one", () => {
    expect(canShift(f({ period: "custom", from: "2026-10-01", to: "2026-10-02" }), -1, TODAY)).toBe(false);
    expect(currentPeriod(f({ period: "month", month: "2025-03" }))).toEqual({ month: "" });
    expect(currentPeriod(f({ year: "2024" }))).toEqual({ year: "" });
  });
});

describe("Month | Year switch and custom", () => {
  it("switches like the Rent Roll", () => {
    expect(switchPeriod(f({ period: "month", month: "2024-05" }), "year", TODAY)).toEqual({ period: "year", year: "2024", month: "", from: "", to: "" });
    expect(switchPeriod(f(), "month", TODAY)).toEqual({ period: "month", year: "", month: "", from: "", to: "" });
    expect(switchPeriod(f({ year: "2024" }), "month", TODAY)).toEqual({ period: "month", year: "", month: "2024-01", from: "", to: "" });
    expect(switchPeriod(f({ period: "custom", from: "2025-03-01", to: "2025-04-01" }), "year", TODAY).year).toBe("2025");
  });

  it("stores a custom range in order", () => {
    expect(setCustom({ from: "2026-10-05", to: "2026-10-01" })).toEqual({ period: "custom", year: "", month: "", from: "2026-10-01", to: "2026-10-05" });
  });

  it("counts calendar months", () => {
    expect(monthsInRange({ from: "2026-01-01", to: "2026-10-28" })).toBe(10);
    expect(monthsInRange({ from: "2025-12-01", to: "2026-01-31" })).toBe(2);
    expect(monthsInRange({ from: "bad", to: "2026-01-31" })).toBe(0);
  });

  it("averages over the months up to today when the period runs past today", () => {
    expect(averageMonths({ from: "2026-01-01", to: "2026-12-31" }, "2026-03-15")).toEqual({ months: 3, soFar: true });
    expect(averageMonths({ from: "2026-03-01", to: "2026-03-31" }, "2026-03-15")).toEqual({ months: 1, soFar: true });
    expect(averageMonths({ from: "2026-01-10", to: "2027-02-01" }, "2026-12-04")).toEqual({ months: 12, soFar: true });
    expect(averageMonths({ from: "2025-01-01", to: "2025-12-31" }, "2026-03-15")).toEqual({ months: 12, soFar: false });
    expect(averageMonths({ from: "2026-01-01", to: "2026-03-15" }, "2026-03-15")).toEqual({ months: 3, soFar: false });
  });

  it("divides the total in cents", () => {
    expect(averagePerMonth("1000.00", 3)).toBe(333.33);
    expect(averagePerMonth("1000.01", 2)).toBe(500.01);
    expect(averagePerMonth("0.00", 12)).toBe(0);
    expect(averagePerMonth("10.00", 0)).toBeNull();
    expect(averagePerMonth("abc", 2)).toBeNull();
  });
});
