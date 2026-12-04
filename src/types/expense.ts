/** Types for the expense endpoints. Source: ../property-os-api/docs/frontend-handoff/API.md section 4 ("Expense", "ExpenseList", "ExpenseSummary", "Catalog items") and section 5 ("Expenses"). */
import type { Document } from "@/types/document";
import type { SelectablePaymentMethod } from "@/types/ledger";

/** A key from GET /expenses/types (the tax treatment): built-ins OPERATING, CAPITAL, NON_DEDUCTIBLE, plus any the Owner adds. */
export type ExpenseType = string;

/** Voiding is the `voided` flag, not a status. */
export type ExpenseStatus = "PENDING_APPROVAL" | "APPROVED" | "REJECTED";

/** GET /expenses/categories (list order; archived ones only with includeArchived=true). */
export interface ExpenseCategoryItem {
  /** Made by the server from the label on create; never changes. */
  key: string;
  label: string;
  /** An expense type key: used when an expense is recorded without a type. */
  defaultType: ExpenseType;
  builtIn: boolean;
  archived: boolean;
  /** Expenses using it (any status, voided too). 0 on a custom item = it can be deleted. */
  expenseCount: number;
}

/** GET /expenses/types (list order). A built-in type's taxDeductible can't change. */
export interface ExpenseTypeItem {
  key: string;
  label: string;
  taxDeductible: boolean;
  builtIn: boolean;
  archived: boolean;
  expenseCount: number;
}

/** GET /expenses/work-types: a fixed list. */
export interface WorkTypeItem {
  key: string;
  label: string;
}

/** The two lists the Owner edits in Settings (`/expenses/{list}`). */
export type ExpenseListKind = "categories" | "types";

/** POST /expenses/categories (PATCH: each optional). label: trimmed, 1–60, unique ignoring case; defaultType: an active type. */
export interface ExpenseCategoryBody {
  label: string;
  defaultType: string;
}

/** POST /expenses/types (PATCH: each optional; a built-in type's taxDeductible can't change). */
export interface ExpenseTypeBody {
  label: string;
  taxDeductible: boolean;
}

/** What the caller can do with this expense right now (the server enforces the same rules). */
export interface ExpenseAllowedActions {
  edit: boolean;
  approve: boolean;
  reject: boolean;
  void: boolean;
  delete: boolean;
}

type UserRef = { id: string; name: string };

/** GET /expenses (items), GET /expenses/:id and every expense write. */
export interface Expense {
  id: string;
  /** "EXP-2026-0001". */
  expenseNumber: string;
  /** "YYYY-MM-DD": the day the money was spent. */
  date: string;
  description: string;
  /** A key from GET /expenses/categories (may be archived). */
  category: string;
  /** That category's current label (archived ones too): show this, not the key. */
  categoryLabel: string;
  /** A key from GET /expenses/types (may be archived). */
  type: ExpenseType;
  typeLabel: string;
  /** The type's flag now (not stored on the expense). */
  taxDeductible: boolean;
  /** Money string, > 0. With hours and hourlyRate always round(hours × hourlyRate, 2). */
  amount: string;
  /** A key from GET /expenses/work-types. */
  workType: string | null;
  /** "1.75": set together with hourlyRate. */
  hours: string | null;
  /** Money string: set together with hours. */
  hourlyRate: string | null;
  /** "YYYY-MM-DD" when it was paid; null = not paid yet. */
  paidOn: string | null;
  /** Documents attached (invoices, payment slips...). */
  documentCount: number;
  /** Vendor invoice or other reference number. */
  reference: string | null;
  /** Never DEPOSIT (refused on every expense body). */
  paymentMethod: SelectablePaymentMethod | null;
  notes: string | null;
  status: ExpenseStatus;
  /** null = portfolio-wide (no single property, Owner only). */
  propertyId: string | null;
  property: { id: string; name: string } | null;
  unitId: string | null;
  /** Always a unit of `property`. */
  unit: { id: string; unitNumber: string } | null;
  vendorId: string | null;
  /** May be archived. */
  vendor: { id: string; name: string; trade: string } | null;
  /** Set when a ticket's resolve recorded it; while set, propertyId and unitId can't change. */
  maintenanceTicketId: string | null;
  maintenanceTicket: { id: string; ticketNumber: number; title: string } | null;
  createdById: string;
  createdBy: UserRef;
  approvedById: string | null;
  approvedBy: UserRef | null;
  rejectedById: string | null;
  rejectedBy: UserRef | null;
  voidedById: string | null;
  voidedBy: UserRef | null;
  /** ISO timestamps. */
  approvedAt: string | null;
  rejectedAt: string | null;
  voidedAt: string | null;
  /** Set only while REJECTED. */
  rejectionReason: string | null;
  /** voidedAt !== null; only an APPROVED expense can be voided. */
  voided: boolean;
  voidReason: string | null;
  allowedActions: ExpenseAllowedActions;
  createdAt: string;
  updatedAt: string;
}

/** GET /expenses: one page plus totals over every matching row. */
export interface ExpenseList {
  items: Expense[];
  page: number;
  pageSize: number;
  totalItems: number;
  /** 0 when nothing matches. */
  totalPages: number;
  totals: {
    /** APPROVED, non-voided. */
    approvedAmount: string;
    pendingAmount: string;
    pendingCount: number;
  };
}

export interface CategoryTotal {
  category: string;
  /** The current label (archived categories too). */
  label: string;
  total: string;
  /** Percent of `total`, 1 decimal. */
  percent: number;
}

export interface TypeTotal {
  type: string;
  label: string;
  taxDeductible: boolean;
  total: string;
  percent: number;
}

/** GET /expenses/summary: APPROVED, non-voided expenses only. */
export interface ExpenseSummary {
  /** The range used, "YYYY-MM-DD". */
  from: string;
  to: string;
  propertyId: string | null;
  total: string;
  /** The same dates one year earlier. */
  previousPeriod: { from: string; to: string; total: string };
  /** 1 decimal; null when the previous total is 0. */
  changePercent: number | null;
  /** total ÷ averageMonths, 2 decimals; null when averageMonths is 0. */
  averageMonthly: string | null;
  /** Calendar months from `from` to the earlier of `to` and today (UTC), both counted, this month as started; 0 when `from` is after today. */
  averageMonths: number;
  largestCategory: CategoryTotal | null;
  /** Every PENDING_APPROVAL expense in scope, ignoring the dates. */
  pending: { count: number; total: string };
  /** `total` split by the type's current taxDeductible flag. */
  deductibleTotal: string;
  nonDeductibleTotal: string;
  /** Above 0 only, largest first. */
  byCategory: CategoryTotal[];
  byType: TypeTotal[];
}

/** GET /expenses query. Booleans go as "true". (A type alias, so it fits apiFetch's `query`.) */
export type ExpenseListQuery = {
  page: number;
  pageSize: number;
  sort?: "date" | "amount";
  order?: "asc" | "desc";
  search?: string;
  propertyId?: string;
  /** Owner only: only portfolio-wide expenses. Never with propertyId or unitId. */
  allProperties?: boolean;
  unitId?: string;
  category?: string;
  vendorId?: string;
  /** Only the expenses that ticket's resolves recorded. */
  maintenanceTicketId?: string;
  type?: ExpenseType;
  /** By the type's current flag. */
  taxDeductible?: boolean;
  workType?: string;
  /** true: paidOn set; false: not paid yet. */
  paid?: boolean;
  status?: ExpenseStatus;
  from?: string;
  to?: string;
  includeVoided?: boolean;
};

/** GET /expenses/summary query. */
export type ExpenseSummaryQuery = {
  from: string;
  to: string;
  propertyId?: string;
};

/** POST /expenses body. amount is a number (max 2 decimals), left out when hours and hourlyRate are sent. No propertyId = portfolio-wide (Owner only). */
export interface ExpenseCreateBody {
  date: string;
  description: string;
  amount?: number;
  category: string;
  type?: ExpenseType;
  propertyId?: string;
  unitId?: string;
  vendorId?: string;
  reference?: string;
  paymentMethod?: SelectablePaymentMethod;
  notes?: string;
  workType?: string;
  hours?: number;
  hourlyRate?: number;
  paidOn?: string;
}

/** POST /expenses (201): the expense plus the documents saved with it (invoiceFiles, then paymentFiles, in sent order). */
export type ExpenseCreated = Expense & { documents: Document[] };

/** PATCH /expenses/:id body. null clears propertyId (portfolio-wide), unitId, vendorId, reference, paymentMethod, notes, workType, hours + hourlyRate, paidOn. */
export interface ExpenseUpdateBody {
  date?: string;
  description?: string;
  amount?: number;
  category?: string;
  type?: ExpenseType;
  propertyId?: string | null;
  unitId?: string | null;
  vendorId?: string | null;
  reference?: string | null;
  paymentMethod?: SelectablePaymentMethod | null;
  notes?: string | null;
  workType?: string | null;
  hours?: number | null;
  hourlyRate?: number | null;
  paidOn?: string | null;
}
