/** Where the expense page was opened from: its first crumb (where Back goes) and its Sidebar item. No React, so it is unit-testable. */
import type { ModuleKey } from "@/components/organisms";
import type { Crumb } from "@/features/shared/DetailParts";

export type ExpenseOrigin = "expenses" | "ticket" | "vendor" | "audit-log";

/** Router state from every link into /expenses/:id. Without `from` (pasted link, new tab) the parent is Expenses. */
export interface ExpensePageState {
  from?: ExpenseOrigin;
  /** With from "ticket": the crumb "Ticket #1025" goes back to the ticket drawer. */
  ticket?: { id: string; number: number };
  /** With from "vendor": the crumb names the vendor and goes back to its page's Expenses tab. */
  vendor?: { id: string; name: string };
}

/** The first crumb, the Sidebar item, and whether Back goes back in history (opened from inside the app). */
export function expenseParent(state: ExpensePageState | null | undefined): { parent: Crumb; nav: ModuleKey; backInHistory: boolean } {
  const backInHistory = Boolean(state?.from);
  if (state?.from === "ticket" && state.ticket) {
    return { parent: { label: `Ticket #${state.ticket.number}`, to: `/maintenance?ticket=${encodeURIComponent(state.ticket.id)}` }, nav: "maintenance", backInHistory };
  }
  if (state?.from === "vendor" && state.vendor) {
    return { parent: { label: state.vendor.name, to: `/vendors/${encodeURIComponent(state.vendor.id)}?tab=expenses` }, nav: "vendors", backInHistory };
  }
  if (state?.from === "audit-log") return { parent: { label: "Audit log", to: "/settings/audit-log" }, nav: "settings", backInHistory };
  return { parent: { label: "Expenses", to: "/expenses" }, nav: "expenses", backInHistory };
}

/** The expense page path. */
export function expensePath(id: string): string {
  return `/expenses/${encodeURIComponent(id)}`;
}
