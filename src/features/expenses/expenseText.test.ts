import { describe, expect, it } from "vitest";
import { deleteConsequence } from "@/features/expenses/expenseText";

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
