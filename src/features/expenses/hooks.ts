import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ApiError, apiFetch } from "@/lib/api";
import { documentKeys } from "@/features/documents/keys";
import { expenseFormData, hasFiles, NO_FILES, type ExpenseFiles } from "@/features/expenses/expenseFiles";
import { expenseKeys } from "@/features/expenses/keys";
import { settingsKeys } from "@/features/settings/keys";
import { maintenanceKeys } from "@/features/maintenance/keys";
import { vendorKeys } from "@/features/vendors/keys";
import type {
  Expense,
  ExpenseCategoryItem,
  ExpenseCreateBody,
  ExpenseCreated,
  ExpenseList,
  ExpenseListQuery,
  ExpenseSummary,
  ExpenseSummaryQuery,
  ExpenseTypeItem,
  ExpenseUpdateBody,
  WorkTypeItem,
} from "@/types/expense";

const path = (id: string) => `/expenses/${encodeURIComponent(id)}`;

/** GET /expenses: one page (server-side search, filters, sort and paging). The last page stays on screen while the next loads. */
export function useExpenses(query: ExpenseListQuery, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: expenseKeys.list(query),
    queryFn: ({ signal }) => apiFetch<ExpenseList>("/expenses", { query, signal }),
    placeholderData: keepPreviousData,
    enabled: opts.enabled ?? true,
  });
}

/** GET /expenses/summary: the KPI cards and "By category" for a date range and property. */
export function useExpenseSummary(query: ExpenseSummaryQuery) {
  return useQuery({
    queryKey: expenseKeys.summary(query),
    queryFn: ({ signal }) => apiFetch<ExpenseSummary>("/expenses/summary", { query, signal }),
    placeholderData: keepPreviousData,
  });
}

/** GET /expenses/:id (404 also when out of scope). `placeholder`: the list row, shown until the detail arrives. */
export function useExpense(id: string, placeholder?: Expense) {
  return useQuery({
    queryKey: expenseKeys.detail(id),
    queryFn: ({ signal }) => apiFetch<Expense>(path(id), { signal }),
    placeholderData: placeholder,
  });
}

/** GET /expenses/categories in list order; `includeArchived` adds the archived ones (filters, labels, Settings). */
export function useExpenseCategories(opts: { includeArchived?: boolean } = {}) {
  const includeArchived = opts.includeArchived ?? false;
  return useQuery({
    queryKey: expenseKeys.catalogList("categories", includeArchived),
    queryFn: ({ signal }) => apiFetch<ExpenseCategoryItem[]>("/expenses/categories", { query: includeArchived ? { includeArchived: true } : undefined, signal }),
    staleTime: 5 * 60 * 1000,
  });
}

/** GET /expenses/types in list order; `includeArchived` adds the archived ones. */
export function useExpenseTypes(opts: { includeArchived?: boolean } = {}) {
  const includeArchived = opts.includeArchived ?? false;
  return useQuery({
    queryKey: expenseKeys.catalogList("types", includeArchived),
    queryFn: ({ signal }) => apiFetch<ExpenseTypeItem[]>("/expenses/types", { query: includeArchived ? { includeArchived: true } : undefined, signal }),
    staleTime: 5 * 60 * 1000,
  });
}

/** GET /expenses/work-types: a fixed list, cached for the session. */
export function useWorkTypes() {
  return useQuery({
    queryKey: expenseKeys.workTypes,
    queryFn: ({ signal }) => apiFetch<WorkTypeItem[]>("/expenses/work-types", { signal }),
    staleTime: Infinity,
    gcTime: Infinity,
  });
}

/**
 * After any expense write: the saved detail into the cache, then lists, summaries, vendors (their expenseCount) and tickets
 * (a linked expense's approval, void or amount changes the ticket's actualCost and the maintenance cost KPIs).
 */
function refreshAfterExpenseChange(qc: QueryClient, saved?: Expense) {
  if (saved) qc.setQueryData(expenseKeys.detail(saved.id), saved);
  // An Owner edit writes an audit log entry (the expense's History).
  void qc.invalidateQueries({ queryKey: settingsKeys.auditLog });
  void qc.invalidateQueries({ queryKey: expenseKeys.all });
  // expenseCount on each category and type (Settings).
  void qc.invalidateQueries({ queryKey: expenseKeys.catalogAll });
  void qc.invalidateQueries({ queryKey: vendorKeys.all });
  void qc.invalidateQueries({ queryKey: maintenanceKeys.all });
}

/** A 409 means someone else changed it ("already approved", "changed at the same time"): refetch so the screen is current. */
function refreshOnConflict(qc: QueryClient, err: unknown) {
  if (err instanceof ApiError && err.status === 409) refreshAfterExpenseChange(qc);
}

/**
 * POST /expenses: APPROVED for the Owner, PENDING_APPROVAL for a manager. With files it is one multipart request (`data`
 * + invoiceFiles + paymentFiles): all or nothing, so a refused file saves nothing and the error names the file. Never
 * sent again by itself (a second expense could be saved).
 */
export function useCreateExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ body, files = NO_FILES }: { body: ExpenseCreateBody; files?: ExpenseFiles }) =>
      hasFiles(files)
        ? apiFetch<ExpenseCreated>("/expenses", { method: "POST", form: expenseFormData(body, files), retry: false })
        : apiFetch<ExpenseCreated>("/expenses", { method: "POST", body, retry: false }),
    onSuccess: (saved) => {
      // The detail cache holds the plain expense (documents are their own list).
      const expense: Expense & { documents?: unknown } = { ...saved };
      delete expense.documents;
      refreshAfterExpenseChange(qc, expense);
      void qc.invalidateQueries({ queryKey: documentKeys.list({ owner: "expenses", ownerId: saved.id }) });
    },
    onError: (err) => refreshOnConflict(qc, err),
  });
}

/** PATCH /expenses/:id. A manager saving their REJECTED expense resubmits it (PENDING_APPROVAL), even with an empty body. */
export function useUpdateExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ExpenseUpdateBody }) => apiFetch<Expense>(path(id), { method: "PATCH", body }),
    onSuccess: (saved) => refreshAfterExpenseChange(qc, saved),
    onError: (err) => refreshOnConflict(qc, err),
  });
}

export type ExpenseAction = "approve" | "reject" | "void";

/** POST /expenses/:id/approve (no body), /reject and /void (`{ reason }`, 1–300). */
export function useExpenseAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action, reason }: { id: string; action: ExpenseAction; reason?: string }) =>
      apiFetch<Expense>(`${path(id)}/${action}`, { method: "POST", body: action === "approve" ? undefined : { reason } }),
    onSuccess: (saved) => refreshAfterExpenseChange(qc, saved),
    onError: (err) => refreshOnConflict(qc, err),
  });
}

/** DELETE /expenses/:id, with its documents. The Owner: any expense (audited); a manager: their own, PENDING_APPROVAL or REJECTED. */
export function useDeleteExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<Expense>(path(id), { method: "DELETE" }),
    onSuccess: (_deleted, id) => {
      // The drawer closes; don't refetch the deleted detail (it would 404).
      qc.removeQueries({ queryKey: expenseKeys.detail(id) });
      qc.removeQueries({ queryKey: documentKeys.list({ owner: "expenses", ownerId: id }) });
      refreshAfterExpenseChange(qc);
      // The audit log has a new "deleted" entry.
      void qc.invalidateQueries({ queryKey: settingsKeys.auditLog });
    },
    onError: (err) => refreshOnConflict(qc, err),
  });
}
