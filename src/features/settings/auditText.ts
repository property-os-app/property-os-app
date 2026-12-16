/**
 * Readable audit log entries (GET /audit-log): action names, "from → to" lines (expense, payment and refund edits, an adjusted
 * charge) and the summary of a deleted expense, payment or refund and of a recorded refund (unit-tested).
 */
import { formatCurrency, formatDate } from "@/lib/format";
import { paymentMethodLabel, readableValue } from "@/lib/labels";
import type { AuditChange, AuditLogEntry, ExpenseDeletedDetails, ExpenseUpdatedDetails } from "@/types/auditLog";

/** Names for ids and keys, from lists the page already has (any may be missing: the raw value shows then). */
export interface AuditLookup {
  category?: (key: string) => string | undefined;
  type?: (key: string) => string | undefined;
  workType?: (key: string) => string | undefined;
  property?: (id: string) => string | undefined;
  unit?: (id: string) => string | undefined;
  vendor?: (id: string) => string | undefined;
}

/** Field names of expense.updated, payment.updated, refund.updated and property.value.updated, in the order they are shown. */
export const AUDIT_FIELD_LABELS: Record<string, string> = {
  date: "Date",
  paymentDate: "Payment date",
  refundedOn: "Refund date",
  description: "Description",
  amount: "Amount",
  hours: "Hours",
  hourlyRate: "Hourly rate",
  category: "Category",
  type: "Type",
  workType: "Work type",
  propertyId: "Property",
  unitId: "Unit",
  vendorId: "Vendor",
  paidOn: "Paid on",
  paymentMethod: "Payment method",
  method: "Method",
  reference: "Reference",
  referenceNumber: "Reference",
  notes: "Notes",
  purchasePrice: "Purchase price",
  purchaseDate: "Closing date",
  currentValue: "Current value",
  currentValueAsOf: "Value as of",
};

/** Names of the actions, readable on their own (the log mixes record types). Expense edits keep "Edited" / "Deleted". */
const ACTION_LABELS: Record<string, string> = {
  "expense.updated": "Edited",
  "expense.deleted": "Deleted",
  "payment.updated": "Payment edited",
  "payment.deleted": "Payment deleted",
  "refund.created": "Refund recorded",
  "refund.updated": "Refund edited",
  "refund.deleted": "Refund deleted",
  "charge.adjusted": "Charge adjusted",
  "property.value.updated": "Property value edited",
};

const FIELD_ORDER = Object.keys(AUDIT_FIELD_LABELS);

/** "Edited", "Deleted"; other actions as readable text ("expense.approved" → "Expense approved"). */
export function auditActionLabel(action: string): string {
  return ACTION_LABELS[action] ?? readableValue(action.replace(/\./g, "_"));
}

/** The text of one value: money, dates and hours formatted; ids and keys named when the lookup knows them; null = "–". */
export function auditValueText(field: string, value: string | null, lookup: AuditLookup = {}): string {
  if (value === null || value === "") return "–";
  switch (field) {
    case "amount":
    case "hourlyRate":
    case "purchasePrice":
    case "currentValue":
      return formatCurrency(value);
    case "date":
    case "paidOn":
    case "paymentDate":
    case "refundedOn":
    case "purchaseDate":
    case "currentValueAsOf":
      return formatDate(value);
    case "hours":
      return `${value} h`;
    case "paymentMethod":
    case "method":
      return paymentMethodLabel(value);
    case "category":
      return lookup.category?.(value) ?? value;
    case "type":
      return lookup.type?.(value) ?? value;
    case "workType":
      return lookup.workType?.(value) ?? readableValue(value);
    case "propertyId":
      return lookup.property?.(value) ?? "another property";
    case "unitId":
      return lookup.unit?.(value) ?? "another unit";
    case "vendorId":
      return lookup.vendor?.(value) ?? "another vendor";
    default:
      return value;
  }
}

export interface AuditChangeLine {
  field: string;
  label: string;
  from: string;
  to: string;
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function isChange(v: unknown): v is AuditChange {
  return isObject(v) && "from" in v && "to" in v;
}

export function isUpdatedDetails(details: unknown): details is ExpenseUpdatedDetails {
  return isObject(details) && isObject(details.changes);
}

export function isDeletedDetails(details: unknown): details is ExpenseDeletedDetails {
  return isObject(details) && isObject(details.expense) && Array.isArray(details.documents);
}

/**
 * expense.updated, payment.updated, refund.updated, property.value.updated → one line per changed field, in form order (unknown fields last):
 * "Amount: $52.50 → $45.00"; a refund's changed deductions as one more line ("Cleaning $100.00" → "None").
 * charge.adjusted → Amount, Invoice (old → new number) and Reason.
 */
export function auditChangeLines(entry: Pick<AuditLogEntry, "details"> & { action?: string }, lookup: AuditLookup = {}): AuditChangeLine[] {
  const d = entry.details;
  if (entry.action === "charge.adjusted" && isObject(d)) {
    return [
      { field: "amount", label: "Amount", from: auditValueText("amount", str(d.from)), to: auditValueText("amount", str(d.to)) },
      { field: "invoice", label: "Invoice", from: str(d.oldInvoiceNumber) ?? "–", to: str(d.newInvoiceNumber) ?? "–" },
      ...(typeof d.reason === "string" && d.reason ? [{ field: "reason", label: "Reason", from: "", to: d.reason }] : []),
    ];
  }
  if (!isUpdatedDetails(d)) return [];
  const changes = d.changes;
  const fields = Object.keys(changes).sort((a, b) => rank(a) - rank(b));
  const lines = fields
    .filter((f) => isChange(changes[f]))
    .map((field) => {
      const c = changes[field] as AuditChange;
      return { field, label: AUDIT_FIELD_LABELS[field] ?? readableValue(field), from: auditValueText(field, str(c.from), lookup), to: auditValueText(field, str(c.to), lookup) };
    });
  const ded = (d as { deductions?: unknown }).deductions;
  if (isObject(ded) && "from" in ded && "to" in ded) lines.push({ field: "deductions", label: "Deductions", from: deductionsText(ded.from), to: deductionsText(ded.to) });
  return lines;
}

/** A refund's deductions as text: "Cleaning $100.00, Keys $50.00", or "None". */
export function deductionsText(list: unknown): string {
  if (!Array.isArray(list) || list.length === 0) return "None";
  return list
    .filter(isObject)
    .map((x) => [str(x.description), x.amount !== undefined ? formatCurrency(str(x.amount)) : null].filter(Boolean).join(" "))
    .join(", ");
}

const rank = (field: string) => {
  const i = FIELD_ORDER.indexOf(field);
  return i < 0 ? FIELD_ORDER.length : i;
};
const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

/** expense.deleted → "Boiler repair · $640.00 · Repairs & Maintenance" and the document names. null for other entries. */
export function deletedSummary(entry: Pick<AuditLogEntry, "details">): { text: string; documents: string[] } | null {
  if (!isDeletedDetails(entry.details)) return null;
  const e = entry.details.expense;
  const parts = [e.description, e.amount ? formatCurrency(e.amount) : null, e.categoryLabel ?? e.category, e.property?.name ?? (e.propertyId === null ? "Portfolio-wide" : null)];
  return { text: parts.filter(Boolean).join(" · "), documents: entry.details.documents.map((d) => d.name || d.fileName) };
}

/**
 * payment.deleted → "$125.00 · Cash · Nov 3, 2026" and its document names; refund.deleted → the same for the refund, with
 * "kept: Cleaning $100.00" and its documents; refund.created → the refund line (no documents: null). null for other entries.
 */
export function moneyRecordSummary(entry: Pick<AuditLogEntry, "action" | "details">): { text: string; documents: string[] | null } | null {
  const d = entry.details;
  if (!isObject(d)) return null;
  const docs = Array.isArray(d.documents) ? d.documents.filter(isObject).map((x) => str(x.name) || str(x.fileName) || "") : null;
  if (entry.action === "payment.deleted" && isObject(d.payment)) {
    const p = d.payment;
    return { text: [formatCurrency(str(p.amount)), p.method ? paymentMethodLabel(String(p.method)) : null, p.paymentDate ? formatDate(str(p.paymentDate)) : null].filter(Boolean).join(" · "), documents: docs ?? [] };
  }
  if ((entry.action === "refund.deleted" || entry.action === "refund.created") && isObject(d.refund)) {
    const r = d.refund;
    const kept = Array.isArray(r.deductions) && r.deductions.length > 0 ? `kept: ${deductionsText(r.deductions)}` : null;
    const text = [formatCurrency(str(r.amount)), r.method ? paymentMethodLabel(String(r.method)) : null, r.refundedOn ? formatDate(str(r.refundedOn)) : null, r.paymentNumber ? `for ${str(r.paymentNumber)}` : null, kept]
      .filter(Boolean)
      .join(" · ");
    return { text, documents: entry.action === "refund.deleted" ? (docs ?? []) : null };
  }
  return null;
}

/** The record's number from the details ("EXP-2026-0042", "PMT-…", "RFD-…", an adjusted charge's old "INV-…"), a property's name, or null. */
export function auditRecordNumber(entry: Pick<AuditLogEntry, "details">): string | null {
  const d = entry.details;
  if (!isObject(d)) return null;
  for (const key of ["expenseNumber", "refundNumber", "paymentNumber", "oldInvoiceNumber", "propertyName"]) if (typeof d[key] === "string") return d[key];
  return null;
}
