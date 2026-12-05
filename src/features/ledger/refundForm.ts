/**
 * The refund form, without React (unit-testable): starting values, the amount that follows the deductions, the live money
 * lines, the checks, the POST / PATCH body and where each backend message goes. All money math in integer cents.
 * Rules (API.md, Refunds): `amount` is what goes back to the tenant and alone counts against the payment's cap; each
 * deduction is a separate OTHER charge (money kept), so the balance after = balance + amount + deductions.
 */
import { centsToAmount, formatCurrency, formatDate, parseDateOnly, todayUTC, toCents } from "@/lib/format";
import { paymentMethodLabels } from "@/lib/labels";
import { balanceTone, balanceValueText, type BalanceTone } from "@/features/leases/stats";
import { balanceSplit } from "@/features/ledger/overdue";
import type { LedgerEntry, PaymentMethod, Refund, RefundBody, SelectablePaymentMethod } from "@/types/ledger";

export const MAX_DEDUCTIONS = 20;
export const MAX_DESCRIPTION = 200;
export const MAX_REFERENCE = 100;
export const MAX_NOTES = 1000;
const MAX_MONEY_CENTS = 999_999_999_999;

/** One deduction row. `key` is local (React key and error routing), never sent. */
export interface RefundDeductionRow {
  key: string;
  description: string;
  amount: number | "";
}

export interface RefundValues {
  amount: number | "";
  /**
   * The amount follows the deductions (credit − deductions, capped at what is left to refund) until the user types in it.
   * Off when editing a saved refund (its amount is kept). Local only, never sent.
   */
  amountAuto: boolean;
  /** "YYYY-MM-DD". */
  refundedOn: string;
  method: SelectablePaymentMethod;
  reference: string;
  notes: string;
  deductions: RefundDeductionRow[];
}

/** What the form checks and counts against. Money as strings from the API. */
export interface RefundContext {
  /** The ledger's summary.credit and summary.balance now. */
  credit: string;
  balance: string;
  /** The payment: its gross amount, the sum of its refunds (this one included when editing) and its date. */
  paymentAmount: string;
  refundedAmount: string;
  paymentDate: string;
  /** When editing: the saved refund's amount and deductions total (they are already in the balance and refundedAmount). */
  editing?: { amount: string; deductionsTotal: string };
}

export type RefundField = "amount" | "refundedOn" | "method" | "reference" | "notes" | "deductions";
export type RefundErrors = Partial<Record<RefundField, string>> & {
  /** By row key. */
  rows?: Record<string, { description?: string; amount?: string }>;
};

let rowCounter = 0;
/** A fresh deduction row. */
export function newRefundDeduction(description = "", amount: number | "" = ""): RefundDeductionRow {
  rowCounter += 1;
  return { key: `rded-${rowCounter}`, description, amount };
}

const cents = (v: number | "") => (v === "" ? 0 : toCents(v));
const moneyValue = (value: string): number | "" => (toCents(value) > 0 ? centsToAmount(toCents(value)) : "");
const isSelectable = (m: PaymentMethod | null | undefined): m is SelectablePaymentMethod => !!m && Object.hasOwn(paymentMethodLabels, m);

/** deductions total, in cents. */
export const deductionsCents = (v: Pick<RefundValues, "deductions">) => v.deductions.reduce((sum, d) => sum + cents(d.amount), 0);

/** What is left to refund on the payment, in cents: amount − refundedAmount (+ this refund's own amount when editing). */
export function leftToRefundCents(ctx: Pick<RefundContext, "paymentAmount" | "refundedAmount" | "editing">): number {
  return Math.max(0, toCents(ctx.paymentAmount) - toCents(ctx.refundedAmount) + toCents(ctx.editing?.amount));
}

/** The automatic amount: credit − deductions, never below $0, capped at what is left to refund. In cents. */
export function autoAmountCents(v: Pick<RefundValues, "deductions">, ctx: RefundContext): number {
  return Math.max(0, Math.min(toCents(ctx.credit) - deductionsCents(v), leftToRefundCents(ctx)));
}

/** The amount set to the automatic one while `amountAuto` is on ("" at $0, so the user types it); unchanged otherwise. */
export function withAutoAmount(v: RefundValues, ctx: RefundContext): RefundValues {
  if (!v.amountAuto) return v;
  const auto = autoAmountCents(v, ctx);
  return { ...v, amount: auto > 0 ? centsToAmount(auto) : "" };
}

/** One field changed: typing in the amount stops it following; any other change recalculates it (while it still follows). */
export function changeRefund<K extends keyof RefundValues>(v: RefundValues, key: K, value: RefundValues[K], ctx: RefundContext): RefundValues {
  const next = { ...v, [key]: value };
  if (key === "amount") next.amountAuto = false;
  return withAutoAmount(next, ctx);
}

/**
 * Starting values. New: today, the payment's method (ACH for one the form can't pick), no deductions, the automatic amount.
 * Edit: the saved refund, amount kept as saved.
 */
export function refundDefaults(ctx: RefundContext, payment: { method: PaymentMethod | null }, saved?: Refund, today = todayUTC()): RefundValues {
  if (saved) {
    return {
      amount: moneyValue(saved.amount),
      amountAuto: false,
      refundedOn: saved.refundedOn,
      method: saved.method,
      reference: saved.reference ?? "",
      notes: saved.notes ?? "",
      deductions: saved.deductions.map((d) => newRefundDeduction(d.description, moneyValue(d.amount))),
    };
  }
  return withAutoAmount(
    { amount: "", amountAuto: true, refundedOn: today, method: isSelectable(payment.method) ? payment.method : "ACH", reference: "", notes: "", deductions: [] },
    ctx,
  );
}

/** The lease balance after saving, in cents (negative = credit): balance + the change in amount + the change in deductions. */
export function balanceAfterCents(v: Pick<RefundValues, "amount" | "deductions">, ctx: RefundContext): number {
  return toCents(ctx.balance) + cents(v.amount) - toCents(ctx.editing?.amount) + deductionsCents(v) - toCents(ctx.editing?.deductionsTotal);
}

/** The tenant owes money after this refund (the yellow note). */
export const owesAfterRefund = (v: Pick<RefundValues, "amount" | "deductions">, ctx: RefundContext) => balanceAfterCents(v, ctx) > 0;

/** "Refund to tenant: $X · Kept: $Y". */
export function refundLine(v: Pick<RefundValues, "amount" | "deductions">): string {
  return `Refund to tenant: ${formatCurrency(centsToAmount(cents(v.amount)))} · Kept: ${formatCurrency(centsToAmount(deductionsCents(v)))}`;
}

/**
 * "Credit now $C · after this refund $Z": $Z as the lease page shows a balance ("Credit $X" or the amount owed, no minus sign),
 * with its tone (green at $0 or a credit; orange when owed but not late; red when some of it is overdue). The deductions are
 * charges due on the refund date, so they count as due then.
 */
export function creditAfterLine(
  v: Pick<RefundValues, "amount" | "deductions" | "refundedOn">,
  ctx: RefundContext,
  entries: Pick<LedgerEntry, "kind" | "voided" | "date" | "amount">[],
  today = todayUTC(),
): { now: string; after: string; tone: BalanceTone } {
  const after = balanceAfterCents(v, ctx);
  const afterMoney = centsToAmount(after).toFixed(2);
  let tone: BalanceTone = "success";
  if (after > 0) {
    const kept = deductionsCents(v);
    const withDeductions = kept > 0 && v.refundedOn ? [...entries, { kind: "CHARGE" as const, voided: false, date: v.refundedOn, amount: centsToAmount(kept).toFixed(2) }] : entries;
    const split = balanceSplit(withDeductions, afterMoney, today);
    tone = balanceTone(split.overdueCents > 0 ? { kind: "overdue", since: today } : { kind: "future", next: today });
  }
  return { now: formatCurrency(ctx.credit), after: balanceValueText(afterMoney), tone };
}

/** The form's checks, like the backend's (the 409 over the cap stays the backup). */
export function refundErrors(v: RefundValues, ctx: RefundContext): RefundErrors {
  const errors: RefundErrors = {};
  const amount = cents(v.amount);
  const left = leftToRefundCents(ctx);
  if (amount <= 0) errors.amount = "Enter an amount above $0.00.";
  else if (amount > MAX_MONEY_CENTS) errors.amount = "At most $9,999,999,999.99.";
  else if (amount > left) errors.amount = `Only ${formatCurrency(centsToAmount(left))} is left to refund on this payment.`;

  if (!v.refundedOn) errors.refundedOn = "Choose the refund date.";
  else if (!parseDateOnly(v.refundedOn)) errors.refundedOn = "Use a full date.";
  else if (v.refundedOn < ctx.paymentDate) errors.refundedOn = `The refund date can't be before the payment date (${formatDate(ctx.paymentDate)}).`;

  if (v.reference.trim().length > MAX_REFERENCE) errors.reference = `Keep it under ${MAX_REFERENCE} characters.`;
  if (v.notes.trim().length > MAX_NOTES) errors.notes = `Keep the notes under ${MAX_NOTES} characters.`;

  if (v.deductions.length > MAX_DEDUCTIONS) errors.deductions = `At most ${MAX_DEDUCTIONS} deductions.`;
  const rows: NonNullable<RefundErrors["rows"]> = {};
  for (const d of v.deductions) {
    const row: { description?: string; amount?: string } = {};
    const text = d.description.trim();
    if (!text) row.description = "Enter a description.";
    else if (text.length > MAX_DESCRIPTION) row.description = `At most ${MAX_DESCRIPTION} characters.`;
    if (cents(d.amount) <= 0) row.amount = "Enter an amount above $0.00.";
    else if (cents(d.amount) > MAX_MONEY_CENTS) row.amount = "At most $9,999,999,999.99.";
    if (row.description || row.amount) rows[d.key] = row;
  }
  if (Object.keys(rows).length > 0) errors.rows = rows;
  return errors;
}

export const hasRefundErrors = (e: RefundErrors) => Object.keys(e).length > 0;

/**
 * The body. New: blank reference / notes and an empty deduction list are left out. Edit (`forEdit`): every field is sent,
 * blank reference / notes as null (clears them), deductions always (they replace the list; [] removes them all).
 */
export function refundBody(v: RefundValues, forEdit = false): RefundBody {
  const reference = v.reference.trim();
  const notes = v.notes.trim();
  const deductions = v.deductions.map((d) => ({ description: d.description.trim(), amount: centsToAmount(cents(d.amount)) }));
  return {
    amount: centsToAmount(cents(v.amount)),
    refundedOn: v.refundedOn,
    method: v.method,
    ...(forEdit ? { reference: reference || null, notes: notes || null, deductions } : { ...(reference ? { reference } : {}), ...(notes ? { notes } : {}), ...(deductions.length > 0 ? { deductions } : {}) }),
  };
}

/**
 * Where a backend message goes: a field ("amount ...", "refundedOn ...", "method ...", "reference ...", "notes ..."), a
 * deduction row by its index ("deductions.0.amount ..."), or the form (null: 409s, the cap, anything else) shown as it is.
 */
export function refundMessageTarget(message: string): { field: Exclude<RefundField, "deductions"> } | { row: number; part: "description" | "amount" } | { field: "deductions" } | null {
  const row = /^deductions\.(\d+)\.(description|amount)\b/.exec(message);
  if (row) return { row: Number(row[1]), part: row[2] as "description" | "amount" };
  if (/^deductions\b/.test(message)) return { field: "deductions" };
  const field = /^(amount|refundedOn|method|reference|notes)\b/.exec(message);
  return field ? { field: field[1] as Exclude<RefundField, "deductions"> } : null;
}
