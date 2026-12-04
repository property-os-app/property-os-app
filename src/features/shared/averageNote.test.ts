import { describe, expect, it } from "vitest";
import { averageNote } from "@/features/shared/averageNote";

const YEAR = { from: "2026-01-01", to: "2026-12-31" };

describe("averageNote", () => {
  it("says 'so far' while the period includes today", () => {
    expect(averageNote(12, YEAR, "2026-12-05")).toBe("over 12 months so far");
    expect(averageNote(1, { from: "2026-12-01", to: "2026-12-31" }, "2026-12-05")).toBe("over 1 month so far");
    expect(averageNote(3, { from: "2026-01-01", to: "2026-03-15" }, "2026-03-15")).toBe("over 3 months so far");
  });

  it("is plain for a past period", () => {
    expect(averageNote(12, { from: "2025-01-01", to: "2025-12-31" }, "2026-12-05")).toBe("over 12 months");
  });

  it("says no months yet for 0 or null", () => {
    expect(averageNote(0, { from: "2027-01-01", to: "2027-12-31" }, "2026-12-05")).toBe("No months yet");
    expect(averageNote(null, YEAR, "2026-12-05")).toBe("No months yet");
  });
});
