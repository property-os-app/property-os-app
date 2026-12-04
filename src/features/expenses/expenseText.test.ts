import { describe, expect, it } from "vitest";
import { deleteConsequence, expenseTimeline } from "@/features/expenses/expenseText";
import type { Expense } from "@/types/expense";

const base = { expenseNumber: "EXP-2026-0042", description: "TEST handyman", amount: "52.50", documentCount: 3, status: "APPROVED" as const, maintenanceTicket: null };

describe("deleteConsequence", () => {
  it("Owner, approved with documents", () => {
    expect(deleteConsequence(base, true)).toBe("EXP-2026-0042 (TEST handyman, $52.50) is removed. Its cost comes off the totals. Also deletes its 3 documents. Recorded in the audit log.");
  });
  it("names a linked ticket and one document", () => {
    expect(deleteConsequence({ ...base, documentCount: 1, maintenanceTicket: { id: "t", ticketNumber: 1025, title: "Leak" } }, true)).toContain("totals and ticket #1025. Also deletes its document.");
  });
  it("a manager's pending one without documents", () => {
    expect(deleteConsequence({ ...base, status: "PENDING_APPROVAL", documentCount: 0 }, false)).toBe("EXP-2026-0042 (TEST handyman, $52.50) is removed.");
  });
});

describe("expenseTimeline", () => {
  const owner = { id: "o", name: "Demo Owner" };
  const manager = { id: "m", name: "Sam Manager" };
  const e = (p: Partial<Expense>) =>
    ({ createdBy: manager, createdById: "m", createdAt: "2026-11-01T10:00:00Z", status: "PENDING_APPROVAL", approvedBy: null, approvedById: null, approvedAt: null, rejectedBy: null, rejectedAt: null, rejectionReason: null, voidedBy: null, voidedAt: null, voidReason: null, ...p }) as unknown as Expense;

  it("a manager's pending one waits", () => {
    expect(expenseTimeline(e({})).map((s) => s.label)).toEqual(["Recorded by Sam Manager", "Waiting for approval"]);
  });
  it("the Owner's own is approved automatically", () => {
    const steps = expenseTimeline(e({ createdBy: owner, createdById: "o", status: "APPROVED", approvedBy: owner, approvedById: "o", approvedAt: "2026-11-01T10:00:00Z" }));
    expect(steps.map((s) => s.label)).toEqual(["Recorded by Demo Owner", "Approved automatically (Owner)"]);
  });
  it("keeps the reject and void reasons", () => {
    const steps = expenseTimeline(e({ status: "REJECTED", rejectedBy: owner, rejectedAt: "2026-11-02T10:00:00Z", rejectionReason: "No receipt", voidedBy: owner, voidedAt: "2026-11-03T10:00:00Z", voidReason: "Duplicate" }));
    expect(steps.slice(1)).toEqual([
      { label: "Rejected by Demo Owner", when: "2026-11-02T10:00:00Z", reason: "No receipt" },
      { label: "Voided by Demo Owner", when: "2026-11-03T10:00:00Z", reason: "Duplicate" },
    ]);
  });
});
