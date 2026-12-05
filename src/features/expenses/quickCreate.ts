/** Creating a category or type from the text typed in the expense form's pickers (Owner): when to offer it and what to send (unit-tested). */
import { findByLabel } from "@/features/settings/expenseLists";
import type { CatalogItem } from "@/features/expenses/catalog";

/** The CPA deductible built-in type ("CPA expense (deductible)"). */
export const DEDUCTIBLE_TYPE = "OPERATING";
/** The longest label the lists take (as in Settings). */
export const MAX_LIST_LABEL = 60;

/** The label to create from the typed text, or null when it shouldn't be offered (nothing typed, or an item already has that label). */
export function createLabel(items: readonly CatalogItem[] | undefined, typed: string): string | null {
  const label = typed.trim().replace(/\s+/g, " ");
  if (!label || !items || findByLabel(items, label)) return null;
  return label;
}

/** A new category's defaultType: the type already picked in the form, else the CPA deductible one, else the first active type. "" when none. */
export function newCategoryDefaultType(types: readonly CatalogItem[] | undefined, picked: string): string {
  const active = (types ?? []).filter((t) => !t.archived);
  if (picked && active.some((t) => t.key === picked)) return picked;
  return active.find((t) => t.key === DEDUCTIBLE_TYPE)?.key ?? active[0]?.key ?? "";
}

/** A local check before POST: "" when fine. */
export function labelError(label: string): string {
  return label.length > MAX_LIST_LABEL ? `Keep it under ${MAX_LIST_LABEL} characters.` : "";
}
