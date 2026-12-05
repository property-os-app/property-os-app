import { describe, expect, it } from "vitest";
import { adjustErrors } from "@/features/ledger/adjust";

describe("adjustErrors", () => {
  it("needs a different amount above $0 and a reason", () => {
    // api-samples/charge-adjusted.json: INV-2026-0140 2000.00 → 1000.00, "Moved out Nov 15: half month".
    expect(adjustErrors("2000.00", 1000, "Moved out Nov 15: half month")).toEqual({});
    expect(adjustErrors("2000.00", 2000, "x").amount).toBe("The charge is already $2,000.00: enter a different amount.");
    expect(adjustErrors("2000.00", "", " ")).toEqual({ amount: "Enter an amount above $0.00.", reason: "Enter a reason." });
    expect(adjustErrors("2000.00", 1, "a".repeat(301)).reason).toBe("Keep the reason under 300 characters.");
  });
});
