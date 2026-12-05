/** Types for the ledger, charges and payments endpoints. Source: ../property-os-api/docs/frontend-handoff/API.md sections 2, 4 ("Charge", "Payment", "Ledger") and 5. */

import type { Document } from "@/types/document";

export type ChargeType = "RENT" | "LATE_FEE" | "OTHER";

/**
 * In the order to show them (API.md section 2). DEPOSIT is set only by a deposit settlement (the part applied to the balance):
 * every request body refuses it. Show it as "Deposit applied".
 */
export type PaymentMethod = SelectablePaymentMethod | "DEPOSIT";

/** The methods a user can pick (every Method select: payments, expenses, ticket resolve, deposit refund). Never DEPOSIT. */
export type SelectablePaymentMethod = "ACH" | "CHECK" | "CREDIT_CARD" | "CASH" | "VENMO" | "ZELLE" | "OTHER";

/** POST /leases/:id/charges answer (ChargeResponse). */
export interface Charge {
  id: string;
  /** "INV-YYYY-NNNN". */
  invoiceNumber: string;
  leaseId: string;
  type: ChargeType;
  description: string;
  /** Money string (fixed 2). */
  amount: string;
  /** "YYYY-MM-DD". */
  dueDate: string;
  /** "YYYY-MM" on RENT charges, else null. */
  periodMonth: string | null;
  voided: boolean;
  /** ISO timestamp. */
  voidedAt: string | null;
  voidedById: string | null;
  voidReason: string | null;
  /** null = billed automatically by the system (API.md, Billing). */
  createdById: string | null;
  /** The refund whose deduction this charge bills ("RFD-…"); null on other charges, and on a voided deduction charge whose refund was edited or deleted. */
  refundId: string | null;
  refundNumber: string | null;
  /** null = billed automatically: show "Auto-billed" (chargeAuthor). */
  createdBy: { id: string; name: string } | null;
  createdAt: string;
  updatedAt: string;
}

/** POST /leases/:id/payments answer (PaymentResponse). */
export interface Payment {
  id: string;
  /** "PMT-YYYY-NNNN". */
  paymentNumber: string;
  leaseId: string;
  /** Money string (fixed 2). */
  amount: string;
  method: PaymentMethod;
  /** "YYYY-MM-DD". */
  paymentDate: string;
  referenceNumber: string | null;
  notes: string | null;
  voided: boolean;
  voidedAt: string | null;
  voidedById: string | null;
  voidReason: string | null;
  /** Its files (receipts...), kept when it is voided. */
  documentCount: number;
  /** Money: the sum of its refunds ("0.00" without). */
  refundedAmount: string;
  /** Money: amount - refundedAmount, what counts in balances. */
  netAmount: string;
  refundCount: number;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

/** PATCH /leases/:id/payments/:paymentId body (OWNER only): every field optional. referenceNumber / notes: null clears. */
export interface PaymentEditBody {
  amount?: number;
  method?: SelectablePaymentMethod;
  paymentDate?: string;
  referenceNumber?: string | null;
  notes?: string | null;
}

/** One deduction of a refund: money kept back, billed as an OTHER charge "Refund deduction: {description} ({refundNumber})". */
export interface RefundDeduction {
  id: string;
  description: string;
  /** Money string. */
  amount: string;
  chargeId: string;
  invoiceNumber: string;
}

/** RefundResponse: money paid back from one payment. Deductions don't count against the payment's cap: `amount` alone does. */
export interface Refund {
  id: string;
  /** "RFD-YYYY-NNNN", never reused. */
  refundNumber: string;
  paymentId: string;
  paymentNumber: string;
  leaseId: string;
  /** Money (fixed 2): what was paid back. */
  amount: string;
  /** "YYYY-MM-DD". */
  refundedOn: string;
  /** Never DEPOSIT. */
  method: SelectablePaymentMethod;
  reference: string | null;
  notes: string | null;
  /** Its proof documents. */
  documentCount: number;
  /** In the order sent. */
  deductions: RefundDeduction[];
  /** Sum of deductions ("0.00" without). */
  deductionsTotal: string;
  createdById: string;
  createdAt: string;
  updatedAt: string;
}

/** The only refund warning: the lease owes money after the change (saved anyway). */
export const BALANCE_OWED_AFTER_REFUND = "BALANCE_OWED_AFTER_REFUND";

/** POST / PATCH refund answer: the refund plus `warnings`; POST also `document` (the proof file, or null). */
export type RefundSaved = Refund & { warnings: string[]; document?: Document | null };

/** POST refund body (JSON, or multipart `data` + `file`). PATCH: the same fields, all optional; reference / notes clear with null; deductions replace the list. */
export interface RefundBody {
  amount: number;
  refundedOn: string;
  method: SelectablePaymentMethod;
  reference?: string | null;
  notes?: string | null;
  /** Max 20. */
  deductions?: { description: string; amount: number }[];
  /** Category of the file sent along (API default RECEIPT); only with a file. */
  documentCategory?: string;
}

/** POST /leases/:id/charges/:chargeId/adjust body. Same permission as Void (money.void). */
export interface ChargeAdjustBody {
  amount: number;
  reason: string;
}

/** POST /leases/:id/charges/:chargeId/adjust answer: the old charge (voided) and its replacement (new number). */
export interface ChargeAdjusted {
  voided: Charge;
  replacement: Charge;
}

/** POST /leases/:id/payments answer only: the payment, and the document made from the sent file (null without one). */
export type PaymentRecorded = Payment & { document: Document | null };

export type LedgerEntryKind = "CHARGE" | "PAYMENT" | "REFUND";

/** One refund as the ledger lists it (under its payment), oldest first. */
export interface LedgerRefund {
  refundId: string;
  refundNumber: string;
  /** refundedOn, "YYYY-MM-DD". */
  date: string;
  /** Money string. */
  amount: string;
  method: PaymentMethod;
}

/**
 * One ledger line: a charge (adds), a payment (subtracts its gross amount) or a refund (adds back, on its own date).
 * Voided entries don't change runningBalance. Same date: charges, then payments, then refunds.
 */
export interface LedgerEntry {
  /** Charge, payment or refund id. */
  id: string;
  kind: LedgerEntryKind;
  /** invoiceNumber, paymentNumber or refundNumber. */
  number: string;
  /** Charges only. */
  type: ChargeType | null;
  /** Charges only. */
  description: string | null;
  /** dueDate (charge), paymentDate (payment) or refundedOn (refund), "YYYY-MM-DD". */
  date: string;
  /** Money string (fixed 2), always positive. A payment's is gross (as received). */
  amount: string;
  /** Payments and refunds. */
  method: PaymentMethod | null;
  /** A payment's reference, or a refund's `reference`. */
  referenceNumber: string | null;
  notes: string | null;
  /** A refund's is its payment's (always false: a payment with refunds can't be voided). */
  voided: boolean;
  voidReason: string | null;
  /** Payments and refunds: how many files they have. null on charges. */
  documentCount: number | null;
  /** Refunds: the refunded payment. null otherwise. */
  paymentId: string | null;
  /** Payments: their refunds and amount - refundedAmount. null otherwise. */
  refundedAmount: string | null;
  netAmount: string | null;
  /** Charges: the deduction's refund ("RFD-…", as on the card). null on payments, refunds and other charges. */
  refundId: string | null;
  refundNumber: string | null;
  /** Money string, may be negative (credit). */
  runningBalance: string;
}

/** Ledger card status (not a DB enum): VOID (voided), PAID (nothing left), OVERDUE (money left, due before UTC today), PARTIAL, UNPAID. */
export type LedgerCardStatus = "PAID" | "PARTIAL" | "UNPAID" | "OVERDUE" | "VOID";

/** One payment applied to a card, oldest first. */
export interface LedgerCardPayment {
  paymentId: string;
  paymentNumber: string;
  /** paymentDate, "YYYY-MM-DD". */
  date: string;
  method: PaymentMethod;
  /** Money string: the part of the payment (net of its refunds) that went to this charge. */
  appliedAmount: string;
  /** The payment's refunds, to show under it. */
  refunds: LedgerRefund[];
}

/** One charge as a card (calculated on every read, FIFO; nothing stored). paid + remaining = amount; both "0.00" when VOID. */
export interface LedgerCard {
  chargeId: string;
  invoiceNumber: string;
  type: ChargeType;
  description: string;
  /** "YYYY-MM": periodMonth on RENT, else the dueDate's month. Group by it for a month view. */
  month: string;
  dueDate: string;
  amount: string;
  paid: string;
  remaining: string;
  status: LedgerCardStatus;
  voidReason: string | null;
  /** The refund whose deduction this charge bills ("RFD-…"); null on other charges, and on a voided deduction charge whose refund was edited or deleted. */
  refundId: string | null;
  refundNumber: string | null;
  /** [] when voided or unpaid. */
  payments: LedgerCardPayment[];
}

/** One payment and the charges it paid (oldest first). applied + unapplied = netAmount; [] and "0.00" when voided. */
export interface LedgerPaymentAllocation {
  paymentId: string;
  paymentNumber: string;
  date: string;
  method: PaymentMethod;
  /** As received (gross). */
  amount: string;
  /** Its refunds, and amount - refundedAmount. */
  refundedAmount: string;
  netAmount: string;
  refunds: LedgerRefund[];
  voided: boolean;
  applied: { chargeId: string; invoiceNumber: string; amount: string }[];
  /** What is left of it (credit). */
  unapplied: string;
}

/** GET /leases/:id/ledger. Entries come oldest first; cards in FIFO order (dueDate, then created); allocations in payment order. */
export interface LedgerResponse {
  leaseId: string;
  leaseNumber: string;
  entries: LedgerEntry[];
  /** One per charge, voided included. */
  cards: LedgerCard[];
  /** One per payment, voided included. */
  paymentAllocations: LedgerPaymentAllocation[];
  summary: {
    /** The lease's rent (fixed 2), null on DRAFT. */
    monthlyRent: string | null;
    totalCharged: string;
    /** Non-voided payments net of their refunds (= totalPaidNet). */
    totalPaid: string;
    /** Non-voided payments as received. */
    totalPaidGross: string;
    totalRefunded: string;
    /** totalPaidGross - totalRefunded. */
    totalPaidNet: string;
    /** totalCharged - totalPaid; negative = credit. */
    balance: string;
    oldestUnpaidDueDate: string | null;
    /** Payments no charge has used yet (never negative): show "Credit". */
    credit: string;
  };
}

/** POST /leases/:id/charges body. periodMonth only (and always) on RENT. Amount is a JSON number, max 2 decimals. */
export interface ChargeCreateBody {
  type: ChargeType;
  description: string;
  amount: number;
  dueDate: string;
  periodMonth?: string;
}

/** POST /leases/:id/payments body. Overpayment is allowed. */
export interface PaymentCreateBody {
  amount: number;
  method: SelectablePaymentMethod;
  paymentDate: string;
  referenceNumber?: string;
  notes?: string;
  /** Category of the file sent along (API default RECEIPT); only with a file. */
  documentCategory?: string;
}

/** Void body for charges and payments: reason trimmed, 1–300 chars. OWNER only. */
export interface VoidBody {
  reason: string;
}
