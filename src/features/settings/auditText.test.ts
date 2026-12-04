import { describe, expect, it } from "vitest";
import { auditActionLabel, auditChangeLines, auditRecordNumber, auditValueText, deletedSummary } from "@/features/settings/auditText";

const updated = {
  details: {
    expenseNumber: "EXP-2026-0042",
    changes: {
      hourlyRate: { from: "30.00", to: null },
      amount: { from: "52.50", to: "45.00" },
      hours: { from: "1.75", to: null },
      category: { from: "REPAIRS", to: "SUPPLIES" },
      paidOn: { from: null, to: "2026-12-04" },
    },
  },
};

describe("auditActionLabel", () => {
  it("names the expense actions and reads others", () => {
    expect(auditActionLabel("expense.updated")).toBe("Edited");
    expect(auditActionLabel("expense.deleted")).toBe("Deleted");
    expect(auditActionLabel("expense.approved")).toBe("Expense approved");
  });
});

describe("auditChangeLines", () => {
  it("lists the changed fields in form order with formatted values", () => {
    const lookup = { category: (k: string) => ({ REPAIRS: "Repairs & Maintenance", SUPPLIES: "Supplies" })[k] };
    expect(auditChangeLines(updated, lookup)).toEqual([
      { field: "amount", label: "Amount", from: "$52.50", to: "$45.00" },
      { field: "hours", label: "Hours", from: "1.75 h", to: "–" },
      { field: "hourlyRate", label: "Hourly rate", from: "$30.00", to: "–" },
      { field: "category", label: "Category", from: "Repairs & Maintenance", to: "Supplies" },
      { field: "paidOn", label: "Paid on", from: "–", to: "Dec 4, 2026" },
    ]);
  });
  it("is empty for other details", () => {
    expect(auditChangeLines({ details: null })).toEqual([]);
    expect(auditChangeLines({ details: { expenseNumber: "x" } })).toEqual([]);
  });
});

describe("auditValueText", () => {
  it("falls back when a name is unknown", () => {
    expect(auditValueText("category", "PEST")).toBe("PEST");
    expect(auditValueText("vendorId", "v1")).toBe("another vendor");
    expect(auditValueText("vendorId", "v1", { vendor: () => "Resident Handyman" })).toBe("Resident Handyman");
    expect(auditValueText("workType", "TRASH_CLEANOUT")).toBe("Trash cleanout");
    expect(auditValueText("paymentMethod", "CHECK")).toBe("Check");
    expect(auditValueText("notes", null)).toBe("–");
  });
});

describe("deletedSummary", () => {
  it("summarises the deleted expense and lists its documents", () => {
    const entry = {
      details: {
        expenseNumber: "EXP-2026-0042",
        expense: { description: "TEST handyman", amount: "52.50", category: "REPAIRS", categoryLabel: "Repairs & Maintenance", property: { id: "p1", name: "Maple Court" }, propertyId: "p1" },
        documents: [{ id: "d1", name: "inv1.pdf", fileName: "inv1.pdf", category: "INVOICE", contentType: "application/pdf", sizeBytes: 100 }],
      },
    };
    expect(deletedSummary(entry)).toEqual({ text: "TEST handyman · $52.50 · Repairs & Maintenance · Maple Court", documents: ["inv1.pdf"] });
    expect(auditRecordNumber(entry)).toBe("EXP-2026-0042");
    expect(deletedSummary(updated)).toBeNull();
  });
});
