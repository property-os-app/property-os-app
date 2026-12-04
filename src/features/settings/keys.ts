import type { AuditLogQuery } from "@/types/auditLog";

/** TanStack Query keys for the Settings page. Manager access lives under managerKeys (properties/keys.ts); the expense lists under expenseKeys.catalog. */
export const settingsKeys = {
  permissions: ["settings", "permissions"] as const,
  billing: ["settings", "billing"] as const,
  /** Every audit log query (the page and each expense's History). */
  auditLog: ["audit-log"] as const,
  auditLogPage: (query: AuditLogQuery) => ["audit-log", query] as const,
};
