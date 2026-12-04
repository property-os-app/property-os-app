/** Types for GET /audit-log (Owner only). Source: ../property-os-api/docs/frontend-handoff/API.md section 4 ("Catalog items": AuditLogEntry) and section 5 ("Audit log"). */
import type { Expense } from "@/types/expense";

/** One changed field: money and hours as 2-decimal strings, dates "YYYY-MM-DD", cleared = null. */
export interface AuditChange {
  from: string | null;
  to: string | null;
}

/** expense.updated: only the fields that changed. */
export interface ExpenseUpdatedDetails {
  expenseNumber: string;
  changes: Record<string, AuditChange>;
}

/** A document of a deleted expense (no storage key). */
export interface AuditDocument {
  id: string;
  name: string;
  fileName: string;
  category: string;
  contentType: string;
  sizeBytes: number;
}

/** expense.deleted: the expense as it was (without allowedActions) and its documents. */
export interface ExpenseDeletedDetails {
  expenseNumber: string;
  expense: Omit<Expense, "allowedActions">;
  documents: AuditDocument[];
}

/** One entry, newest first. `action` today: "expense.updated" or "expense.deleted"; other values may come later (shown as text). */
export interface AuditLogEntry {
  id: string;
  action: string;
  /** e.g. "Expense". */
  entityType: string;
  /** The record's id; still set after it was deleted. */
  entityId: string;
  /** Depends on `action`; unknown actions keep an unknown shape. */
  details: unknown;
  /** ISO timestamp. */
  createdAt: string;
  user: { id: string; name: string };
}

/** GET /audit-log: one page. */
export interface AuditLogPage {
  items: AuditLogEntry[];
  page: number;
  pageSize: number;
  totalItems: number;
  /** 0 when nothing matches. */
  totalPages: number;
}

/** GET /audit-log query. from / to: inclusive UTC days of createdAt. */
export type AuditLogQuery = {
  page: number;
  pageSize?: number;
  entityType?: string;
  entityId?: string;
  from?: string;
  to?: string;
};
