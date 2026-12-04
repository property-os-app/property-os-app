import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { expenseKeys } from "@/features/expenses/keys";
import { refreshAfterMoneyChange } from "@/features/ledger/hooks";
import { orderByKeys } from "@/features/settings/expenseLists";
import { managerKeys, propertyKeys } from "@/features/properties/keys";
import { settingsKeys } from "@/features/settings/keys";
import type { AuditLogPage, AuditLogQuery } from "@/types/auditLog";
import type { PermissionCatalogItem } from "@/types/auth";
import type { BillingRunResponse, BillingSettings } from "@/types/billing";
import type { ExpenseCategoryBody, ExpenseCategoryItem, ExpenseListKind, ExpenseTypeBody, ExpenseTypeItem } from "@/types/expense";
import type { ManagerAccess, ManagerAccessBody } from "@/types/manager";

/** GET /settings/permissions (OWNER): the permission catalog, in catalog order. It only changes with a backend release. */
export function usePermissionCatalog() {
  return useQuery({
    queryKey: settingsKeys.permissions,
    queryFn: ({ signal }) => apiFetch<PermissionCatalogItem[]>("/settings/permissions", { signal }),
    staleTime: 60 * 60_000,
  });
}

/** GET /managers/:userId/access (OWNER): the manager's permission keys and assigned property ids. */
export function useManagerAccess(userId: string) {
  return useQuery({
    queryKey: managerKeys.access(userId),
    queryFn: ({ signal }) => apiFetch<ManagerAccess>(`/managers/${encodeURIComponent(userId)}/access`, { signal }),
  });
}

/**
 * PUT /managers/:userId/access (OWNER): replaces both lists. Then refreshes every manager query (list counts, access)
 * and every property query (lists embed managers; the detail prefix covers the Property page Managers card).
 */
export function useUpdateManagerAccess(userId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ManagerAccessBody) =>
      apiFetch<ManagerAccess>(`/managers/${encodeURIComponent(userId)}/access`, { method: "PUT", body }),
    onSuccess: (access) => {
      qc.setQueryData(managerKeys.access(userId), access);
      void qc.invalidateQueries({ queryKey: managerKeys.all });
      void qc.invalidateQueries({ queryKey: propertyKeys.all });
    },
  });
}

/** GET /settings/billing (OWNER): { billingLeadDays }. `enabled: false` for managers (403), who don't see the lead days. */
export function useBillingSettings(enabled = true) {
  return useQuery({
    queryKey: settingsKeys.billing,
    queryFn: ({ signal }) => apiFetch<BillingSettings>("/settings/billing", { signal }),
    enabled,
  });
}

/** PATCH /settings/billing (OWNER): a whole number 1–28 (else 400). Applies from the next run; billed charges don't move. */
export function useUpdateBilling() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: BillingSettings) => apiFetch<BillingSettings>("/settings/billing", { method: "PATCH", body }),
    onSuccess: (settings) => qc.setQueryData(settingsKeys.billing, settings),
  });
}

/** POST /settings/billing/run (OWNER, no body): today's billing at once. Safe to repeat. Balances change, so money queries refresh. */
export function useRunBilling() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiFetch<BillingRunResponse>("/settings/billing/run", { method: "POST" }),
    onSuccess: () => refreshAfterMoneyChange(qc),
  });
}

type CatalogItem = ExpenseCategoryItem | ExpenseTypeItem;
const listPath = (list: ExpenseListKind, key?: string) => `/expenses/${list}${key ? `/${encodeURIComponent(key)}` : ""}`;

/**
 * After a change to an expense category or type: both lists (a type's label shows as a category's default) and every
 * expense query (labels, and a type's deductible flag moves past expenses between the summary's totals).
 */
function refreshAfterListChange(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: expenseKeys.catalogAll });
  void qc.invalidateQueries({ queryKey: expenseKeys.all });
}

/** POST /expenses/categories `{ label, defaultType }` or /expenses/types `{ label, taxDeductible }` (Owner). The key is made by the server. */
export function useCreateListItem(list: ExpenseListKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ExpenseCategoryBody | ExpenseTypeBody) => apiFetch<CatalogItem>(listPath(list), { method: "POST", body }),
    onSuccess: () => refreshAfterListChange(qc),
  });
}

/** PATCH /expenses/{list}/:key: label, defaultType (categories) or taxDeductible (custom types only: 409 on a built-in). */
export function useUpdateListItem(list: ExpenseListKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, body }: { key: string; body: Partial<ExpenseCategoryBody & ExpenseTypeBody> }) =>
      apiFetch<CatalogItem>(listPath(list, key), { method: "PATCH", body }),
    onSuccess: () => refreshAfterListChange(qc),
  });
}

/** POST /expenses/{list}/:key/archive or /unarchive. 409 with the server's reason (last active item, a category's default type...). */
export function useArchiveListItem(list: ExpenseListKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, archive }: { key: string; archive: boolean }) =>
      apiFetch<CatalogItem>(`${listPath(list, key)}/${archive ? "archive" : "unarchive"}`, { method: "POST" }),
    onSuccess: () => refreshAfterListChange(qc),
  });
}

/** DELETE /expenses/{list}/:key: custom and unused only (409 "Archive it instead" otherwise). */
export function useDeleteListItem(list: ExpenseListKind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (key: string) => apiFetch<CatalogItem>(listPath(list, key), { method: "DELETE" }),
    onSuccess: () => refreshAfterListChange(qc),
  });
}

/**
 * PUT /expenses/{list}/order `{ keys }`: every key, archived included. The new order shows at once (optimistic) and the
 * answer (the whole list) replaces it; on an error the list is refetched.
 */
export function useReorderList(list: ExpenseListKind) {
  const qc = useQueryClient();
  const key = expenseKeys.catalogList(list, true);
  return useMutation({
    mutationFn: (keys: string[]) => apiFetch<CatalogItem[]>(`${listPath(list)}/order`, { method: "PUT", body: { keys } }),
    onMutate: async (keys) => {
      await qc.cancelQueries({ queryKey: key });
      qc.setQueryData<CatalogItem[]>(key, (old) => (old ? orderByKeys(old, keys) : old));
    },
    onSuccess: (saved) => {
      qc.setQueryData(key, saved);
      refreshAfterListChange(qc);
    },
    onError: () => refreshAfterListChange(qc),
  });
}

/** GET /audit-log (Owner): one page, newest first. The last page stays on screen while the next loads. */
export function useAuditLog(query: AuditLogQuery, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: settingsKeys.auditLogPage(query),
    queryFn: ({ signal }) => apiFetch<AuditLogPage>("/audit-log", { query, signal }),
    placeholderData: keepPreviousData,
    enabled: opts.enabled ?? true,
  });
}
