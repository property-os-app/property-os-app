/** Options from the expense category / type lists (GET /expenses/categories and /types): what each picker offers (unit-tested). */

/** The part of a category or type item the pickers need. */
export interface CatalogItem {
  key: string;
  label: string;
  archived: boolean;
}

export interface CatalogOption {
  value: string;
  label: string;
}

/**
 * A form select: the active items in list order. An expense that already has an archived one keeps it, so `current`
 * (its key and the label from the expense) is added at the end as "{label} (archived)" when it isn't active.
 */
export function formOptions(items: readonly CatalogItem[] | undefined, current?: { key: string; label: string } | null): CatalogOption[] {
  const options = (items ?? []).filter((i) => !i.archived).map((i) => ({ value: i.key, label: i.label }));
  if (current?.key && !options.some((o) => o.value === current.key)) options.push({ value: current.key, label: `${current.label} (archived)` });
  return options;
}

/** A list filter: every item (archived ones too, old expenses keep them), archived ones marked. */
export function filterOptions(items: readonly CatalogItem[] | undefined): CatalogOption[] {
  return (items ?? []).map((i) => ({ value: i.key, label: i.archived ? `${i.label} (archived)` : i.label }));
}

/** A key's label from a list; the key itself until it loads (never blank). */
export function catalogLabel(items: readonly { key: string; label: string }[] | undefined, key: string): string {
  return items?.find((i) => i.key === key)?.label ?? key;
}
