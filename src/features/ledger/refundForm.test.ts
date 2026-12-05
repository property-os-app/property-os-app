import { describe, expect, it } from "vitest";
import { ApiError, errorText } from "@/lib/api";
import {
  autoAmountCents,
  balanceAfterCents,
  changeRefund,
  creditAfterLine,
  leftToRefundCents,
  newRefundDeduction,
  owesAfterRefund,
  refundBody,
  refundDefaults,
  refundErrors,
  refundLine,
  refundMessageTarget,
  type RefundContext,
} from "@/features/ledger/refundForm";
import type { Refund } from "@/types/ledger";

// api-samples/refunds.json (lease L8: November rent 2000.00 adjusted to 1000.00, paid 2000.00, refunded 900.00 with a 100.00 cleaning deduction).
const SAVED: Refund = {
  id: "cmx7b3e4r0001rf9d2f4h6j8k",
  refundNumber: "RFD-2026-0001",
  paymentId: "cmx7a1q2w0001rf8k3m5n7p9q",
  paymentNumber: "PMT-2026-0120",
  leaseId: "demo2-lease-l08",
  amount: "900.00",
  refundedOn: "2026-11-20",
  method: "ZELLE",
  reference: "ZL-77812",
  notes: "Unused half of November, less cleaning",
  createdById: "d797a655-b0ba-4111-b84d-3767ae97482b",
  createdAt: "2026-11-20T15:02:11.481Z",
  updatedAt: "2026-11-20T15:02:11.481Z",
  documentCount: 1,
  deductions: [{ id: "cmx7b3e4r0003rf9d4h6k8m0n", description: "Cleaning", amount: "100.00", chargeId: "cmx7b3e4r0002rf9d3g5j7l9m", invoiceNumber: "INV-2026-0142" }],
  deductionsTotal: "100.00",
};

// Before the refund: rent adjusted to 1000.00, so 1000.00 of the 2000.00 payment is credit.
const ctx: RefundContext = { credit: "1000.00", balance: "-1000.00", paymentAmount: "2000.00", refundedAmount: "0.00", paymentDate: "2026-11-03" };
const payment = { method: "ZELLE" as const };

describe("refund amount default", () => {
  it("is the credit, capped at what is left to refund", () => {
    expect(refundDefaults(ctx, payment, undefined, "2026-11-20").amount).toBe(1000);
    expect(refundDefaults({ ...ctx, credit: "5000.00", balance: "-5000.00" }, payment).amount).toBe(2000);
  });

  it("is empty when the credit is $0", () => {
    expect(refundDefaults({ ...ctx, credit: "0.00", balance: "0.00" }, payment).amount).toBe("");
  });

  it("follows the deductions (credit − deductions, never below $0) until the user types an amount", () => {
    let v = refundDefaults(ctx, payment);
    v = changeRefund(v, "deductions", [newRefundDeduction("Cleaning", 100)], ctx);
    expect(v.amount).toBe(900);
    v = changeRefund(v, "deductions", [newRefundDeduction("Cleaning", 1500)], ctx);
    expect(v.amount).toBe("");
    v = changeRefund(v, "amount", 300, ctx);
    v = changeRefund(v, "deductions", [], ctx);
    expect(v.amount).toBe(300);
    expect(v.amountAuto).toBe(false);
  });

  it("uses the payment's method, ACH for DEPOSIT", () => {
    expect(refundDefaults(ctx, payment).method).toBe("ZELLE");
    expect(refundDefaults(ctx, { method: "DEPOSIT" }).method).toBe("ACH");
  });

  it("edit: prefilled with the saved refund, the amount kept as saved", () => {
    const editCtx: RefundContext = { ...ctx, credit: "0.00", balance: "0.00", refundedAmount: "900.00", editing: { amount: "900.00", deductionsTotal: "100.00" } };
    const v = refundDefaults(editCtx, payment, SAVED);
    expect(v).toMatchObject({ amount: 900, amountAuto: false, refundedOn: "2026-11-20", method: "ZELLE", reference: "ZL-77812" });
    expect(v.deductions.map((d) => [d.description, d.amount])).toEqual([["Cleaning", 100]]);
    expect(leftToRefundCents(editCtx)).toBe(200000);
    expect(autoAmountCents(v, editCtx)).toBe(0);
  });
});

describe("refund math", () => {
  it("the docs' example: refund 900 with a 100 deduction leaves the balance at 0.00", () => {
    const v = { amount: 900 as const, deductions: [newRefundDeduction("Cleaning", 100)] };
    expect(balanceAfterCents(v, ctx)).toBe(0);
    expect(owesAfterRefund(v, ctx)).toBe(false);
    expect(refundLine(v)).toBe("Refund to tenant: $900.00 · Kept: $100.00");
  });

  it("owes money when refund + kept is more than the credit", () => {
    const v = { amount: 950, deductions: [newRefundDeduction("Cleaning", 100)] };
    expect(balanceAfterCents(v, ctx)).toBe(5000);
    expect(owesAfterRefund(v, ctx)).toBe(true);
  });

  it("edit: only the change counts (the saved refund is already in the balance)", () => {
    const editCtx: RefundContext = { ...ctx, credit: "0.00", balance: "0.00", refundedAmount: "900.00", editing: { amount: "900.00", deductionsTotal: "100.00" } };
    expect(balanceAfterCents({ amount: 900, deductions: [newRefundDeduction("Cleaning", 100)] }, editCtx)).toBe(0);
    expect(balanceAfterCents({ amount: 800, deductions: [newRefundDeduction("Cleaning", 100)] }, editCtx)).toBe(-10000);
  });

  it("the credit line: no minus sign, green with a credit, orange when owed but not late, red when overdue", () => {
    const v = { amount: 500 as const, deductions: [], refundedOn: "2026-11-20" };
    expect(creditAfterLine(v, ctx, [], "2026-11-20")).toEqual({ now: "$1,000.00", after: "Credit $500.00", tone: "success" });
    // Owed 50.00 by the deduction due today: not late yet.
    const kept = { amount: 1000 as const, deductions: [newRefundDeduction("Keys", 50)], refundedOn: "2026-11-20" };
    expect(creditAfterLine(kept, ctx, [], "2026-11-20")).toMatchObject({ after: "$50.00", tone: "warning" });
    // Owed 50.00 by an older charge: overdue.
    const over = { amount: 1050 as const, deductions: [], refundedOn: "2026-11-20" };
    expect(creditAfterLine(over, { ...ctx, paymentAmount: "2000.00" }, [{ kind: "CHARGE", voided: false, date: "2026-11-01", amount: "1000.00" }], "2026-11-20")).toMatchObject({ after: "$50.00", tone: "danger" });
  });
});

describe("refundErrors", () => {
  const base = refundDefaults(ctx, payment, undefined, "2026-11-20");

  it("going over what is left to refund is an inline error before save", () => {
    expect(refundErrors({ ...base, amount: 2000.01 }, ctx).amount).toBe("Only $2,000.00 is left to refund on this payment.");
    expect(refundErrors({ ...base, amount: 2000 }, ctx).amount).toBeUndefined();
  });

  it("amount above $0, date not before the payment, deduction rows filled", () => {
    const row = newRefundDeduction("", "");
    const e = refundErrors({ ...base, amount: "", refundedOn: "2026-11-01", deductions: [row] }, ctx);
    expect(e.amount).toBe("Enter an amount above $0.00.");
    expect(e.refundedOn).toBe("The refund date can't be before the payment date (Nov 3, 2026).");
    expect(e.rows?.[row.key]).toEqual({ description: "Enter a description.", amount: "Enter an amount above $0.00." });
  });

  it("at most 20 deductions", () => {
    const rows = Array.from({ length: 21 }, () => newRefundDeduction("Key", 1));
    expect(refundErrors({ ...base, deductions: rows }, ctx).deductions).toBe("At most 20 deductions.");
  });
});

describe("refundBody", () => {
  it("new: blank fields and an empty list left out", () => {
    expect(refundBody({ ...refundDefaults(ctx, payment, undefined, "2026-11-20"), reference: " ", notes: "" })).toEqual({ amount: 1000, refundedOn: "2026-11-20", method: "ZELLE" });
  });

  it("edit: blanks clear with null, deductions always sent", () => {
    const v = { ...refundDefaults(ctx, payment, SAVED), reference: "", notes: "  ", deductions: [] };
    expect(refundBody(v, true)).toEqual({ amount: 900, refundedOn: "2026-11-20", method: "ZELLE", reference: null, notes: null, deductions: [] });
  });

  it("deductions trimmed, as numbers", () => {
    const v = { ...refundDefaults(ctx, payment, undefined, "2026-11-20"), deductions: [newRefundDeduction(" Cleaning ", 100)] };
    expect(refundBody(v).deductions).toEqual([{ description: "Cleaning", amount: 100 }]);
  });
});

describe("refundMessageTarget", () => {
  it("routes field and row messages; the 409 over the cap stays on the form, as is", () => {
    expect(refundMessageTarget("deductions.0.amount must be greater than 0")).toEqual({ row: 0, part: "amount" });
    expect(refundMessageTarget("refundedOn (2026-11-01) can't be before the payment date (2026-11-03)")).toEqual({ field: "refundedOn" });
    // api-samples/refund-409-over.json
    expect(refundMessageTarget("Refunds of PMT-2026-0120 would total 2100.00, more than the payment's 2000.00 (1100.00 left to refund).")).toBeNull();
  });
});

describe("409s", () => {
  it("show the API message as it is (the way every dialog shows errors)", () => {
    const over = "Refunds of PMT-2026-0120 would total 2100.00, more than the payment's 2000.00 (1100.00 left to refund).";
    expect(errorText(new ApiError(409, [over], "Conflict"))).toBe(over);
    expect(errorText(new ApiError(409, ["Payment PMT-2026-0120 has 1 refund; delete them first."], "Conflict"))).toBe("Payment PMT-2026-0120 has 1 refund; delete them first.");
  });
});
