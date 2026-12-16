import { describe, expect, it } from "vitest";
import { auditActionLabel, auditChangeLines, auditRecordNumber, auditValueText, deletedSummary, moneyRecordSummary } from "@/features/settings/auditText";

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

describe("property values", () => {
  it("property.value.updated: labels, money and dates in form order", () => {
    const entry = {
      action: "property.value.updated",
      details: {
        propertyName: "Willow Park Commons",
        changes: { currentValueAsOf: { from: null, to: "2026-11-30" }, currentValue: { from: null, to: "742500.00" }, purchaseDate: { from: "2023-09-07", to: null }, purchasePrice: { from: "640000.00", to: "650000.00" } },
      },
    };
    expect(auditActionLabel(entry.action)).toBe("Property value edited");
    expect(auditRecordNumber(entry)).toBe("Willow Park Commons");
    expect(auditChangeLines(entry).map((l) => `${l.label}: ${l.from} → ${l.to}`)).toEqual([
      "Purchase price: $640,000.00 → $650,000.00",
      "Closing date: Sep 7, 2023 → –",
      "Current value: – → $742,500.00",
      "Value as of: – → Nov 30, 2026",
    ]);
  });
});

describe("payments, refunds and adjusted charges", () => {
  it("names the new actions on their own", () => {
    expect(auditActionLabel("payment.updated")).toBe("Payment edited");
    expect(auditActionLabel("payment.deleted")).toBe("Payment deleted");
    expect(auditActionLabel("refund.created")).toBe("Refund recorded");
    expect(auditActionLabel("refund.updated")).toBe("Refund edited");
    expect(auditActionLabel("refund.deleted")).toBe("Refund deleted");
    expect(auditActionLabel("charge.adjusted")).toBe("Charge adjusted");
  });

  it("payment.updated: the changed fields (api-samples/payment-updated.json's edit)", () => {
    const entry = { action: "payment.updated", details: { paymentNumber: "PMT-2026-0121", changes: { notes: { from: null, to: "Counted again: 125.00" }, paymentDate: { from: "2026-11-02", to: "2026-11-03" }, method: { from: "CHECK", to: "CASH" } } } };
    expect(auditChangeLines(entry).map((l) => `${l.label}: ${l.from} → ${l.to}`)).toEqual(["Payment date: Nov 2, 2026 → Nov 3, 2026", "Method: Check → Cash", "Notes: – → Counted again: 125.00"]);
    expect(auditRecordNumber(entry)).toBe("PMT-2026-0121");
  });

  it("refund.updated: fields and the deductions line", () => {
    const entry = {
      action: "refund.updated",
      details: {
        refundNumber: "RFD-2026-0001",
        paymentNumber: "PMT-2026-0120",
        changes: { amount: { from: "900.00", to: "850.00" } },
        deductions: { from: [{ description: "Cleaning", amount: "100.00" }], to: [{ description: "Cleaning", amount: "100.00" }, { description: "Keys", amount: "50.00" }] },
      },
    };
    expect(auditChangeLines(entry).map((l) => `${l.label}: ${l.from} → ${l.to}`)).toEqual(["Amount: $900.00 → $850.00", "Deductions: Cleaning $100.00 → Cleaning $100.00, Keys $50.00"]);
    expect(auditRecordNumber(entry)).toBe("RFD-2026-0001");
  });

  it("charge.adjusted: amount, invoice numbers and reason (api-samples/charge-adjusted.json)", () => {
    const entry = { action: "charge.adjusted", details: { from: "2000.00", to: "1000.00", reason: "Moved out Nov 15: half month", oldInvoiceNumber: "INV-2026-0140", newInvoiceNumber: "INV-2026-0141", newChargeId: "c2" } };
    expect(auditChangeLines(entry)).toEqual([
      { field: "amount", label: "Amount", from: "$2,000.00", to: "$1,000.00" },
      { field: "invoice", label: "Invoice", from: "INV-2026-0140", to: "INV-2026-0141" },
      { field: "reason", label: "Reason", from: "", to: "Moved out Nov 15: half month" },
    ]);
    expect(auditRecordNumber(entry)).toBe("INV-2026-0140");
  });

  it("summaries of a deleted payment, a deleted refund and a recorded refund", () => {
    const payment = { amount: "125.00", method: "CASH", paymentDate: "2026-11-03" };
    expect(moneyRecordSummary({ action: "payment.deleted", details: { paymentNumber: "PMT-2026-0121", payment, documents: [] } })).toEqual({ text: "$125.00 · Cash · Nov 3, 2026", documents: [] });
    const refund = { amount: "900.00", method: "ZELLE", refundedOn: "2026-11-20", paymentNumber: "PMT-2026-0120", deductions: [{ description: "Cleaning", amount: "100.00" }] };
    expect(moneyRecordSummary({ action: "refund.deleted", details: { refundNumber: "RFD-2026-0001", refund, documents: [{ name: "Zelle refund.pdf", fileName: "z.pdf" }] } })).toEqual({
      text: "$900.00 · Zelle · Nov 20, 2026 · for PMT-2026-0120 · kept: Cleaning $100.00",
      documents: ["Zelle refund.pdf"],
    });
    expect(moneyRecordSummary({ action: "refund.created", details: { refundNumber: "RFD-2026-0001", refund } })?.documents).toBeNull();
    expect(moneyRecordSummary({ action: "expense.deleted", details: {} })).toBeNull();
  });
});
