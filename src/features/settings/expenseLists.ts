/** The Settings "Expense categories" / "Expense types" lists: reordering and texts (unit-tested). */
import type { ExpenseListKind } from "@/types/expense";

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
