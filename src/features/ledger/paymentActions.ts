/**
 * Which row actions a ledger entry gets, and which are disabled with a hint. No React, so it is unit-testable.
 * The UI hides what the role can't do; the backend is the real guard (its 409s stay the backup).
 */
import { formatCurrency, toCents } from "@/lib/format";
import type { LedgerEntry } from "@/types/ledger";

/** What the user may do in the ledger. */
export interface LedgerRights {
  /** Void charges and payments, adjust charges (entry.void: OWNER, or a manager with money.void). */
  canVoid: boolean;
  /** Re-enter a voided charge (charge.create). */
  canCharge: boolean;
  /** Re-enter a voided payment (payment.create). */
  canPay: boolean;
  /** Edit, refund and delete payments; edit and delete refunds (payment.manage: OWNER only). */
  canManagePayments: boolean;
}

export type EntryAction = "edit" | "refund" | "void" | "delete" | "reenter" | "adjust";

/** One action of a row; `hint` set = shown disabled with that hint. */
export interface EntryActionItem {
  action: EntryAction;
  hint?: string;
}

/** The muted note on a DEPOSIT payment, in place of its actions (the API's own 409 text). */
export const DEPOSIT_NOTE = "Managed from the lease's Deposit screen.";
export const DELETE_REFUNDS_FIRST = "Delete the refunds first.";
export const NOTHING_LEFT_TO_REFUND = "Nothing left to refund.";

/** A refund deduction's charge (API.md, Charge): the API marks it with `refundId` / `refundNumber`. It changes only through its refund. */
export const isRefundDeduction = (charge: { refundId: string | null }) => charge.refundId != null;

/**
 * A voided charge that was once a refund deduction. Text check on purpose: the API clears `refundId` when the refund is edited or
 * deleted, so the description is the only mark left. Used only to hide Re-enter (a copy would read as a deduction with no refund).
 */
export const wasRefundDeduction = (charge: { voided: boolean; description: string | null }) =>
  charge.voided && (charge.description ?? "").startsWith("Refund deduction:");

/** A DEPOSIT payment (the part of a deposit applied at settlement): never edited, deleted, refunded or voided here. */
export const isDepositPayment = (e: Pick<LedgerEntry, "kind" | "method">) => e.kind === "PAYMENT" && e.method === "DEPOSIT";

/** The payment has refunds: it can't be voided or deleted until they are deleted. */
export const hasRefunds = (e: Pick<LedgerEntry, "refundedAmount">) => toCents(e.refundedAmount) > 0;

/** What is left to refund on a payment: its net amount (amount − refunds), in cents. */
export const leftToRefund = (e: Pick<LedgerEntry, "amount" | "refundedAmount">) => toCents(e.amount) - toCents(e.refundedAmount);

/**
 * A row's actions in menu order.
 * Charge: Void and Adjust amount (live, canVoid; not on a refund deduction: it changes only through its refund), Re-enter
 * (voided, canCharge; not on a former deduction: a copy would look like a deduction too).
 * Payment: none on DEPOSIT. Live: Edit, Refund (disabled when nothing is left), Void, Delete (both disabled while it has
 * refunds). Voided: Re-enter (canPay) and Delete.
 * Refund: Edit and Delete (Owner).
 * `canReenter`: a prefill exists for the voided entry.
 */
export function entryActions(e: LedgerEntry, rights: LedgerRights, canReenter = true): EntryActionItem[] {
  const out: EntryActionItem[] = [];
  if (e.kind === "REFUND") {
    if (rights.canManagePayments) out.push({ action: "edit" }, { action: "delete" });
    return out;
  }
  if (e.kind === "CHARGE") {
    if (!e.voided) {
      if (rights.canVoid && !isRefundDeduction(e)) out.push({ action: "void" }, { action: "adjust" });
    } else if (rights.canCharge && canReenter && !wasRefundDeduction(e)) out.push({ action: "reenter" });
    return out;
  }
  if (isDepositPayment(e)) return out;
  const blocked = hasRefunds(e) ? DELETE_REFUNDS_FIRST : undefined;
  if (e.voided) {
    if (rights.canPay && canReenter) out.push({ action: "reenter" });
    if (rights.canManagePayments) out.push({ action: "delete" });
    return out;
  }
  if (rights.canManagePayments) {
    out.push({ action: "edit" });
    out.push(leftToRefund(e) > 0 ? { action: "refund" } : { action: "refund", hint: NOTHING_LEFT_TO_REFUND });
  }
  if (rights.canVoid) out.push({ action: "void", hint: blocked });
  if (rights.canManagePayments) out.push({ action: "delete", hint: blocked });
  return out;
}

/** "Refunded $X" under a payment with refunds, else null. */
export function refundedNote(e: Pick<LedgerEntry, "refundedAmount">): string | null {
  return hasRefunds(e) ? `Refunded ${formatCurrency(e.refundedAmount)}` : null;
}
