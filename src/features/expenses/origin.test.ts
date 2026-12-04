import { describe, expect, it } from "vitest";
import { expenseParent, expensePath } from "@/features/expenses/origin";

describe("expenseParent", () => {
  it("defaults to Expenses without going back in history (pasted link)", () => {
    expect(expenseParent(null)).toEqual({ parent: { label: "Expenses", to: "/expenses" }, nav: "expenses", backInHistory: false });
  });

  it("goes back in history from the list", () => {
    expect(expenseParent({ from: "expenses" })).toEqual({ parent: { label: "Expenses", to: "/expenses" }, nav: "expenses", backInHistory: true });
  });

  it("names the ticket, the vendor or the audit log", () => {
    expect(expenseParent({ from: "ticket", ticket: { id: "t 1", number: 1025 } })).toEqual({
      parent: { label: "Ticket #1025", to: "/maintenance?ticket=t%201" },
      nav: "maintenance",
      backInHistory: true,
    });
    expect(expenseParent({ from: "vendor", vendor: { id: "v1", name: "Resident Handyman" } }).parent).toEqual({ label: "Resident Handyman", to: "/vendors/v1?tab=expenses" });
    expect(expenseParent({ from: "audit-log" }).parent).toEqual({ label: "Audit log", to: "/settings/audit-log" });
  });

  it("falls back to Expenses when the origin's details are missing", () => {
    expect(expenseParent({ from: "ticket" }).parent.label).toBe("Expenses");
  });

  it("builds the page path", () => {
    expect(expensePath("a/b")).toBe("/expenses/a%2Fb");
  });
});
