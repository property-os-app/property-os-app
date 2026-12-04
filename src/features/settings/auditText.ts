/** Readable audit log entries (GET /audit-log): action names, "from → to" lines and the deleted expense's summary (unit-tested). */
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

/** expense.updated's field names, in the order they are shown. */
export const AUDIT_FIELD_LABELS: Record<string, string> = {
  date: "Date",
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
  reference: "Reference",
  notes: "Notes",
};

const FIELD_ORDER = Object.keys(AUDIT_FIELD_LABELS);

/** "Edited", "Deleted"; other actions as readable text ("expense.approved" → "Expense approved"). */
export function auditActionLabel(action: string): string {
  if (action === "expense.updated") return "Edited";
  if (action === "expense.deleted") return "Deleted";
  return readableValue(action.replace(/\./g, "_"));
}

/** The text of one value: money, dates and hours formatted; ids and keys named when the lookup knows them; null = "–". */
export function auditValueText(field: string, value: string | null, lookup: AuditLookup = {}): string {
  if (value === null || value === "") return "–";
  switch (field) {
    case "amount":
    case "hourlyRate":
      return formatCurrency(value);
    case "date":
    case "paidOn":
      return formatDate(value);
    case "hours":
      return `${value} h`;
    case "paymentMethod":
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

/** expense.updated → one line per changed field, in form order (unknown fields last): "Amount: $52.50 → $45.00". */
export function auditChangeLines(entry: Pick<AuditLogEntry, "details">, lookup: AuditLookup = {}): AuditChangeLine[] {
  if (!isUpdatedDetails(entry.details)) return [];
  const changes = entry.details.changes;
  const fields = Object.keys(changes).sort((a, b) => rank(a) - rank(b));
  return fields
    .filter((f) => isChange(changes[f]))
    .map((field) => {
      const c = changes[field] as AuditChange;
      return { field, label: AUDIT_FIELD_LABELS[field] ?? readableValue(field), from: auditValueText(field, str(c.from), lookup), to: auditValueText(field, str(c.to), lookup) };
    });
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

/** The record's number from the details ("EXP-2026-0042"), or null. */
export function auditRecordNumber(entry: Pick<AuditLogEntry, "details">): string | null {
  const d = entry.details;
  return isObject(d) && typeof d.expenseNumber === "string" ? d.expenseNumber : null;
}
