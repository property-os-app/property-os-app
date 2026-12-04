/** Who may add and delete an expense's documents (rules.md "Documents": expense documents), and how they are grouped (unit-tested). */
import { canManageDocuments } from "@/features/auth/permissions";
import type { Me } from "@/types/auth";
import type { Document } from "@/types/document";
import type { Expense } from "@/types/expense";

type Caller = Pick<Me, "id" | "role" | "permissions">;

/** Add: the Owner, or a manager with expenses.record while the expense isn't voided (409 otherwise). */
export function canUploadExpenseDocument(me: Caller, expense: Pick<Expense, "voided">): boolean {
  if (me.role === "OWNER") return true;
  return canManageDocuments(me, "expenses") && !expense.voided;
}

/** Delete: the Owner any document; a manager only their own uploads, with expenses.record, never on a voided expense. */
export function canDeleteExpenseDocument(me: Caller, expense: Pick<Expense, "voided">, doc: Pick<Document, "uploadedBy">): boolean {
  if (me.role === "OWNER") return true;
  return canUploadExpenseDocument(me, expense) && doc.uploadedBy.id === me.id;
}

/** The drawer's groups, in order: Invoices, Payment slips / receipts, Other (anything else). */
export const EXPENSE_DOCUMENT_GROUPS = [
  { key: "INVOICE", title: "Invoices" },
  { key: "PAYMENT_PROOF", title: "Payment slips / receipts" },
  { key: "OTHER", title: "Other" },
] as const;

/** Documents by group (newest first inside each, as listed). Unknown categories go to Other. */
export function groupExpenseDocuments<T extends Pick<Document, "category">>(docs: readonly T[]): Record<"INVOICE" | "PAYMENT_PROOF" | "OTHER", T[]> {
  const groups: Record<"INVOICE" | "PAYMENT_PROOF" | "OTHER", T[]> = { INVOICE: [], PAYMENT_PROOF: [], OTHER: [] };
  for (const d of docs) (d.category === "INVOICE" || d.category === "PAYMENT_PROOF" ? groups[d.category] : groups.OTHER).push(d);
  return groups;
}
