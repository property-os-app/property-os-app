import { describe, expect, it } from "vitest";
import { canDeleteExpenseDocument, canUploadExpenseDocument, groupExpenseDocuments } from "@/features/expenses/documentRules";

const owner = { id: "o1", role: "OWNER" as const, permissions: [] };
const manager = { id: "m1", role: "PROPERTY_MANAGER" as const, permissions: ["expenses.record"] };
const viewer = { id: "m2", role: "PROPERTY_MANAGER" as const, permissions: [] };
const mine = { uploadedBy: { id: "m1", email: "m@x.com" } };
const theirs = { uploadedBy: { id: "o1", email: "o@x.com" } };

describe("expense document rules", () => {
  it("the Owner adds and deletes any document, voided expenses too", () => {
    expect(canUploadExpenseDocument(owner, { voided: true })).toBe(true);
    expect(canDeleteExpenseDocument(owner, { voided: true }, mine)).toBe(true);
  });
  it("a manager with expenses.record adds, and deletes only their own uploads", () => {
    expect(canUploadExpenseDocument(manager, { voided: false })).toBe(true);
    expect(canDeleteExpenseDocument(manager, { voided: false }, mine)).toBe(true);
    expect(canDeleteExpenseDocument(manager, { voided: false }, theirs)).toBe(false);
  });
  it("a voided expense is read-only for managers", () => {
    expect(canUploadExpenseDocument(manager, { voided: true })).toBe(false);
    expect(canDeleteExpenseDocument(manager, { voided: true }, mine)).toBe(false);
  });
  it("a manager without expenses.record can't change them", () => {
    expect(canUploadExpenseDocument(viewer, { voided: false })).toBe(false);
    expect(canDeleteExpenseDocument(viewer, { voided: false }, { uploadedBy: { id: "m2", email: "" } })).toBe(false);
  });
});

describe("groupExpenseDocuments", () => {
  it("groups by category, unknown ones under Other, keeping order", () => {
    const docs = [{ category: "PAYMENT_PROOF", n: 1 }, { category: "INVOICE", n: 2 }, { category: "OTHER", n: 3 }, { category: "INVOICE", n: 4 }, { category: "WEIRD", n: 5 }];
    const g = groupExpenseDocuments(docs);
    expect(g.INVOICE.map((d) => d.n)).toEqual([2, 4]);
    expect(g.PAYMENT_PROOF.map((d) => d.n)).toEqual([1]);
    expect(g.OTHER.map((d) => d.n)).toEqual([3, 5]);
  });
});
