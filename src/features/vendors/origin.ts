/** Where the vendor page was opened from: its first crumb (where Back goes) and its Sidebar item. No React, so it is unit-testable. */
import type { ModuleKey } from "@/components/organisms";
import type { Crumb } from "@/features/shared/DetailParts";

export type VendorOrigin = "vendors" | "expense" | "ticket";

/** Router state from every link into /vendors/:id. Without `from` (pasted link, new tab) the parent is Vendors. */
export interface VendorPageState {
  from?: VendorOrigin;
  /** With from "expense": the crumb "EXP-2026-0028" links back to that expense page. */
  expense?: { id: string; number: string };
  /** With from "ticket": the crumb "Ticket #1025" goes back to the ticket drawer. */
  ticket?: { id: string; number: number };
}

/** The vendor page path, with an optional tab ("/vendors/v1?tab=expenses"). */
export function vendorPath(id: string, tab?: "overview" | "tickets" | "expenses"): string {
  return `/vendors/${encodeURIComponent(id)}${tab ? `?tab=${tab}` : ""}`;
}

/** The first crumb, the Sidebar item, and whether Back goes back in history (opened from inside the app). */
export function vendorParent(state: VendorPageState | null | undefined): { parent: Crumb; nav: ModuleKey; backInHistory: boolean } {
  const backInHistory = Boolean(state?.from);
  if (state?.from === "expense" && state.expense) {
    return { parent: { label: state.expense.number, to: `/expenses/${encodeURIComponent(state.expense.id)}` }, nav: "expenses", backInHistory };
  }
  if (state?.from === "ticket" && state.ticket) {
    return { parent: { label: `Ticket #${state.ticket.number}`, to: `/maintenance?ticket=${encodeURIComponent(state.ticket.id)}` }, nav: "maintenance", backInHistory };
  }
  return { parent: { label: "Vendors", to: "/vendors" }, nav: "vendors", backInHistory };
}
