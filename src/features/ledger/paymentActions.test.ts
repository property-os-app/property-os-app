import { describe, expect, it } from "vitest";
import { DELETE_REFUNDS_FIRST, entryActions, isRefundDeduction, NOTHING_LEFT_TO_REFUND, refundedNote, wasRefundDeduction, type LedgerRights } from "@/features/ledger/paymentActions";
import type { LedgerEntry } from "@/types/ledger";

const OWNER: LedgerRights = { canVoid: true, canCharge: true, canPay: true, canManagePayments: true };
/** A manager with money.record and money.void: no edit, refund or delete. */
const MANAGER: LedgerRights = { canVoid: true, canCharge: true, canPay: true, canManagePayments: false };
const MANAGER_NO_VOID: LedgerRights = { ...MANAGER, canVoid: false };

const entry = (over: Partial<LedgerEntry>): LedgerEntry => ({
  id: "x",
  kind: "PAYMENT",
  number: "PMT-2026-0120",
  type: null,
  description: null,
  date: "2026-11-03",
  amount: "2000.00",
  method: "ZELLE",
  referenceNumber: null,
  notes: null,
  voided: false,
  voidReason: null,
  documentCount: 0,
  paymentId: null,
  refundedAmount: "0.00",
  netAmount: "2000.00",
  refundId: null,
  refundNumber: null,
  runningBalance: "0.00",
  ...over,
});

const names = (items: ReturnType<typeof entryActions>) => items.map((i) => (i.hint ? `${i.action}(${i.hint})` : i.action));

// api-samples/ledger-refund.json, entries[] (lease L8: rent 2000.00 voided and re-billed at 1000.00, PMT paid 2000.00,
// refunded 900.00 with a 100.00 cleaning deduction). Inline slice: the docs stay in the backend repo.
const charge = (over: Partial<LedgerEntry>) => entry({ kind: "CHARGE", type: "RENT", method: null, documentCount: null, refundedAmount: null, netAmount: null, ...over });
const VOIDED_RENT = charge({ id: "cmx79z8y70001iv7c1b3d5f7h", number: "INV-2026-0140", description: "Monthly Rent - November 2026", date: "2026-11-01", amount: "2000.00", voided: true, voidReason: "Moved out Nov 15: half month" });
const LIVE_RENT = charge({ id: "cmx7a9s8d0003rf8k5p7r9t1v", number: "INV-2026-0141", description: "Monthly Rent - November 2026", date: "2026-11-01", amount: "1000.00", runningBalance: "1000.00" });
const PAYMENT = entry({ id: "cmx7a1q2w0001rf8k3m5n7p9q", number: "PMT-2026-0120", date: "2026-11-01", referenceNumber: "ZL-77001", refundedAmount: "900.00", netAmount: "1100.00", runningBalance: "-1000.00" });
const DEDUCTION = charge({
  id: "cmx7b3e4r0002rf9d3g5j7l9m",
  number: "INV-2026-0142",
  type: "OTHER",
  description: "Refund deduction: Cleaning (RFD-2026-0001)",
  date: "2026-11-20",
  amount: "100.00",
  refundId: "cmx7b3e4r0001rf9d2f4h6j8k",
  refundNumber: "RFD-2026-0001",
  runningBalance: "-900.00",
});
const REFUND = entry({ id: "cmx7b3e4r0001rf9d2f4h6j8k", kind: "REFUND", number: "RFD-2026-0001", date: "2026-11-20", amount: "900.00", referenceNumber: "ZL-77812", notes: "Unused half of November, less cleaning", documentCount: 1, paymentId: "cmx7a1q2w0001rf8k3m5n7p9q", refundedAmount: null, netAmount: null });
const SAMPLE = [VOIDED_RENT, LIVE_RENT, PAYMENT, DEDUCTION, REFUND];

describe("payment actions", () => {
  it("owner: Edit, Refund, Void, Delete", () => {
    expect(names(entryActions(entry({}), OWNER))).toEqual(["edit", "refund", "void", "delete"]);
  });

  it("managers see no Edit, Refund or Delete (only Void with money.void)", () => {
    expect(names(entryActions(entry({}), MANAGER))).toEqual(["void"]);
    expect(names(entryActions(entry({}), MANAGER_NO_VOID))).toEqual([]);
  });

  it("DEPOSIT payments: no actions at all", () => {
    expect(entryActions(entry({ method: "DEPOSIT" }), OWNER)).toEqual([]);
    expect(entryActions(entry({ method: "DEPOSIT", voided: true }), OWNER)).toEqual([]);
  });

  it("voided: only Delete (plus the existing Re-enter)", () => {
    expect(names(entryActions(entry({ voided: true }), OWNER))).toEqual(["reenter", "delete"]);
    expect(names(entryActions(entry({ voided: true }), MANAGER))).toEqual(["reenter"]);
  });

  it("with refunds: Delete and Void disabled with the hint, for managers too", () => {
    const refunded = entry({ refundedAmount: "900.00", netAmount: "1100.00" });
    expect(names(entryActions(refunded, OWNER))).toEqual(["edit", "refund", `void(${DELETE_REFUNDS_FIRST})`, `delete(${DELETE_REFUNDS_FIRST})`]);
    expect(names(entryActions(refunded, MANAGER))).toEqual([`void(${DELETE_REFUNDS_FIRST})`]);
  });

  it("fully refunded: Refund disabled", () => {
    expect(names(entryActions(entry({ refundedAmount: "2000.00", netAmount: "0.00" }), OWNER))).toContain(`refund(${NOTHING_LEFT_TO_REFUND})`);
  });

  it("'Refunded $X' only with refunds", () => {
    expect(refundedNote(entry({ refundedAmount: "900.00" }))).toBe("Refunded $900.00");
    expect(refundedNote(entry({}))).toBeNull();
  });
});

describe("refund and charge actions", () => {
  it("refund rows: Edit and Delete for the owner only", () => {
    const refund = entry({ kind: "REFUND", number: "RFD-2026-0001", paymentId: "p", refundedAmount: null, netAmount: null });
    expect(names(entryActions(refund, OWNER))).toEqual(["edit", "delete"]);
    expect(entryActions(refund, MANAGER)).toEqual([]);
  });

  it("charges: Void and Adjust amount with entry.void; Re-enter when voided", () => {
    const charge = entry({ kind: "CHARGE", number: "INV-2026-0140", type: "RENT", description: "Monthly Rent - November 2026", method: null, refundedAmount: null, netAmount: null });
    expect(names(entryActions(charge, OWNER))).toEqual(["void", "adjust"]);
    expect(names(entryActions(charge, MANAGER_NO_VOID))).toEqual([]);
    expect(names(entryActions({ ...charge, voided: true }, OWNER))).toEqual(["reenter"]);
  });

  it("refund deduction charges: no Void and no Adjust amount", () => {
    expect(entryActions(DEDUCTION, OWNER)).toEqual([]);
    expect(entryActions(DEDUCTION, MANAGER)).toEqual([]);
  });

  it("a voided former deduction (refundId cleared): no Re-enter; another voided charge keeps it", () => {
    const former = { ...DEDUCTION, voided: true, voidReason: "Refund RFD-2026-0001 changed", refundId: null, refundNumber: null };
    expect(entryActions(former, OWNER)).toEqual([]);
    expect(names(entryActions(VOIDED_RENT, OWNER))).toEqual(["reenter"]);
  });
});

describe("isRefundDeduction / wasRefundDeduction (api-samples/ledger-refund.json)", () => {
  it("isRefundDeduction is refundId != null: only the deduction charge", () => {
    expect(SAMPLE.filter(isRefundDeduction).map((e) => e.number)).toEqual(["INV-2026-0142"]);
    // A live charge whose text looks like a deduction but has no refundId keeps Void and Adjust amount.
    const lookalike = { ...LIVE_RENT, description: "Refund deduction: Cleaning (RFD-2026-0001)" };
    expect(names(entryActions(lookalike, OWNER))).toEqual(["void", "adjust"]);
  });

  it("the sample's payment and refund: blocked Void / Delete, Edit / Delete on the refund", () => {
    expect(names(entryActions(PAYMENT, OWNER))).toEqual(["edit", "refund", `void(${DELETE_REFUNDS_FIRST})`, `delete(${DELETE_REFUNDS_FIRST})`]);
    expect(names(entryActions(REFUND, OWNER))).toEqual(["edit", "delete"]);
  });

  it("wasRefundDeduction: voided and described 'Refund deduction:' only", () => {
    expect(SAMPLE.filter(wasRefundDeduction)).toEqual([]);
    expect(wasRefundDeduction({ voided: true, description: "Refund deduction: Keys (RFD-2026-0003)" })).toBe(true);
    expect(wasRefundDeduction({ voided: false, description: "Refund deduction: Keys (RFD-2026-0003)" })).toBe(false);
    expect(wasRefundDeduction({ voided: true, description: "Monthly Rent - November 2026" })).toBe(false);
  });
});
