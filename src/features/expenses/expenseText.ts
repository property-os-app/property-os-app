/** Display texts for an expense. */
import { formatCurrency } from "@/lib/format";
import type { Expense } from "@/types/expense";
import { unitLabel } from "@/lib/labels";

/** An expense with no property: for the whole portfolio (Owner only). The sidebar's "All properties" means no filter. */
export const PORTFOLIO_WIDE = "Portfolio-wide";

/** The property name, or "Portfolio-wide". */
export function propertyText(e: Pick<Expense, "property">): string {
  return e.property?.name ?? PORTFOLIO_WIDE;
}

/** "Maple Court · Unit 4B", "Maple Court" or "Portfolio-wide". */
export function propertyLine(e: Pick<Expense, "property" | "unit">): string {
  return e.unit ? `${propertyText(e)} · ${unitLabel(e.unit.unitNumber)}` : propertyText(e);
}

/** The Owner's own expenses are approved on creation (approvedBy = createdBy); nobody can approve their own otherwise. */
export function isAutoApproved(e: Pick<Expense, "status" | "approvedById" | "createdById">): boolean {
  return e.status === "APPROVED" && e.approvedById !== null && e.approvedById === e.createdById;
}

/**
 * Delete expense text: it removes the expense and its N documents; an approved one also leaves totals and any linked
 * ticket's cost; the Owner's delete is recorded in the audit log.
 */
export function deleteConsequence(expense: Pick<Expense, "expenseNumber" | "description" | "amount" | "documentCount" | "status" | "maintenanceTicket">, isOwner: boolean): string {
  const parts = [`${expense.expenseNumber} (${expense.description}, ${formatCurrency(expense.amount)}) is removed.`];
  if (expense.status === "APPROVED") parts.push(expense.maintenanceTicket ? "Its cost comes off the totals and ticket #" + expense.maintenanceTicket.ticketNumber + "." : "Its cost comes off the totals.");
  if (expense.documentCount > 0) parts.push(`Also deletes its ${expense.documentCount === 1 ? "document" : `${expense.documentCount} documents`}.`);
  if (isOwner) parts.push("Recorded in the audit log.");
  return parts.join(" ");
}

/** The approval steps, oldest first: recorded, approved (or "automatically (Owner)"), rejected and voided with their reasons, waiting. */
export function expenseTimeline(e: Expense): { label: string; when: string | null; reason?: string | null }[] {
  const steps: { label: string; when: string | null; reason?: string | null }[] = [{ label: `Recorded by ${e.createdBy.name}`, when: e.createdAt }];
  if (e.status === "APPROVED" && isAutoApproved(e)) steps.push({ label: "Approved automatically (Owner)", when: e.approvedAt });
  else if (e.approvedBy) steps.push({ label: `Approved by ${e.approvedBy.name}`, when: e.approvedAt });
  if (e.rejectedBy) steps.push({ label: `Rejected by ${e.rejectedBy.name}`, when: e.rejectedAt, reason: e.rejectionReason });
  if (e.voidedBy) steps.push({ label: `Voided by ${e.voidedBy.name}`, when: e.voidedAt, reason: e.voidReason });
  if (e.status === "PENDING_APPROVAL") steps.push({ label: "Waiting for approval", when: null });
  return steps;
}
