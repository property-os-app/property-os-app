/** The Settings "Expense categories" / "Expense types" lists: reordering and texts (unit-tested). */
import type { ExpenseCategoryItem, ExpenseListKind, ExpenseTypeItem } from "@/types/expense";

/**
 * The whole list's keys (archived included, as PUT /order needs) after moving `key` one step up or down among the
 * `visible` keys (archived ones may be hidden): it swaps places with its visible neighbour. null when it can't move.
 */
export function moveKey(all: readonly string[], visible: readonly string[], key: string, direction: "up" | "down"): string[] | null {
  const i = visible.indexOf(key);
  const neighbour = visible[direction === "up" ? i - 1 : i + 1];
  if (i < 0 || neighbour === undefined) return null;
  const next = [...all];
  const a = next.indexOf(key);
  const b = next.indexOf(neighbour);
  if (a < 0 || b < 0) return null;
  next[a] = neighbour;
  next[b] = key;
  return next;
}

/** Reorders items by a list of keys (the optimistic order while PUT /order saves). Unknown keys are dropped, missing items kept at the end. */
export function orderByKeys<T extends { key: string }>(items: readonly T[], keys: readonly string[]): T[] {
  const byKey = new Map(items.map((i) => [i.key, i]));
  const ordered = keys.map((k) => byKey.get(k)).filter((i): i is T => i !== undefined);
  return [...ordered, ...items.filter((i) => !keys.includes(i.key))];
}

/** Words per list: "category" / "categories", "type" / "types". */
export const LIST_WORDS: Record<ExpenseListKind, { one: string; many: string; title: string }> = {
  categories: { one: "category", many: "categories", title: "Expense categories" },
  types: { one: "type", many: "types", title: "Expense types" },
};

/** "Used by 12 expenses", "Not used yet". */
export function usageText(count: number): string {
  if (count === 0) return "Not used yet";
  return `Used by ${count} ${count === 1 ? "expense" : "expenses"}`;
}

/** True for the 409 delete messages that say to archive instead (built-in, or in use). */
export function suggestsArchive(message: string): boolean {
  return /archive it instead/i.test(message);
}

/** A category (has defaultType) rather than a type. */
export const isCategory = (item: ExpenseCategoryItem | ExpenseTypeItem): item is ExpenseCategoryItem => "defaultType" in item;

/**
 * The 409 for a label already in the list: `An expense category named "X" already exists.` or `… already exists (archived).
 * Unarchive it instead.` → `{ archived }`; anything else → null.
 */
export function alreadyExists(message: string): { archived: boolean } | null {
  if (!/ named ".*" already exists/.test(message)) return null;
  return { archived: /already exists \(archived\)/.test(message) };
}

/** The item with this label, ignoring case and surrounding spaces (labels are unique that way). */
export function findByLabel<T extends { label: string }>(items: readonly T[] | undefined, label: string): T | undefined {
  const wanted = label.trim().toLowerCase();
  return items?.find((i) => i.label.trim().toLowerCase() === wanted);
}
