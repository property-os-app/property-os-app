import type { ExpenseListKind, ExpenseListQuery, ExpenseSummaryQuery } from "@/types/expense";

/** TanStack Query keys for expenses. Invalidating `all` refreshes lists (the page and each vendor's), summaries and details. */
export const expenseKeys = {
  all: ["expenses"] as const,
  lists: ["expenses", "list"] as const,
  list: (query: ExpenseListQuery) => ["expenses", "list", query] as const,
  summary: (query: ExpenseSummaryQuery) => ["expenses", "summary", query] as const,
  detail: (id: string) => ["expenses", "detail", id] as const,
  /** Every query of one catalog list (active and with archived). Outside `all`, but refreshed after expense writes (expenseCount). */
  catalog: (list: ExpenseListKind) => ["expense-catalog", list] as const,
  catalogList: (list: ExpenseListKind, includeArchived: boolean) => ["expense-catalog", list, includeArchived] as const,
  catalogAll: ["expense-catalog"] as const,
  /** GET /expenses/work-types: fixed. */
  workTypes: ["expense-work-types"] as const,
};
