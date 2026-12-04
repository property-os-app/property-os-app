import { describe, expect, it } from "vitest";
import { vendorParent, vendorPath } from "@/features/vendors/origin";

describe("vendorParent", () => {
  it("defaults to Vendors without going back in history (pasted link)", () => {
    expect(vendorParent(null)).toEqual({ parent: { label: "Vendors", to: "/vendors" }, nav: "vendors", backInHistory: false });
  });

  it("goes back in history from the list", () => {
    expect(vendorParent({ from: "vendors" })).toEqual({ parent: { label: "Vendors", to: "/vendors" }, nav: "vendors", backInHistory: true });
  });

  it("names the expense or the ticket", () => {
    expect(vendorParent({ from: "expense", expense: { id: "e 1", number: "EXP-2026-0028" } })).toEqual({
      parent: { label: "EXP-2026-0028", to: "/expenses/e%201" },
      nav: "expenses",
      backInHistory: true,
    });
    expect(vendorParent({ from: "ticket", ticket: { id: "t1", number: 1025 } })).toEqual({
      parent: { label: "Ticket #1025", to: "/maintenance?ticket=t1" },
      nav: "maintenance",
      backInHistory: true,
    });
  });

  it("falls back to Vendors when the origin's details are missing", () => {
    expect(vendorParent({ from: "expense" }).parent.label).toBe("Vendors");
  });

  it("builds the page path", () => {
    expect(vendorPath("a/b")).toBe("/vendors/a%2Fb");
    expect(vendorPath("v1", "expenses")).toBe("/vendors/v1?tab=expenses");
  });
});
