import { useState } from "react";
import { Button, Input, Select, Small, Toggle } from "@/components/atoms";
import { FormField, InlineError, toast } from "@/components/molecules";
import { Modal } from "@/components/organisms";
import { ApiError, errorText } from "@/lib/api";
import { catalogLabel, formOptions } from "@/features/expenses/catalog";
import { alreadyExists, isCategory, LIST_WORDS } from "@/features/settings/expenseLists";
import { useCreateListItem, useUpdateListItem } from "@/features/settings/hooks";
import type { ExpenseCategoryItem, ExpenseListKind, ExpenseTypeItem } from "@/types/expense";

type Item = ExpenseCategoryItem | ExpenseTypeItem;

/**
 * Add or edit an expense category or type (Settings, and "+ Add new…" in the expense form): Label, plus Default type (categories, active types) or "Tax deductible" (types; fixed on built-ins, with a warning when a used custom type changes).
 */
export function ListItemModal({
  list,
  item,
  types,
  onClose,
  onCreated,
  onExists,
}: {
  list: ExpenseListKind;
  item: Item | null;
  types: ExpenseTypeItem[] | undefined;
  onClose: () => void;
  /** After an add: the new item (the expense form selects it). */
  onCreated?: (item: Item) => void;
  /** An add that hits "already exists" (409): the label tried and whether that one is archived; the modal leaves the rest to the caller. */
  onExists?: (conflict: { label: string; archived: boolean }) => void;
}) {
  const words = LIST_WORDS[list];
  const create = useCreateListItem(list);
  const update = useUpdateListItem(list);
  const [label, setLabel] = useState(item?.label ?? "");
  const firstActiveType = types?.find((t) => !t.archived)?.key ?? "";
  const [defaultType, setDefaultType] = useState(item && isCategory(item) ? item.defaultType : "");
  const [taxDeductible, setTaxDeductible] = useState(item && !isCategory(item) ? item.taxDeductible : true);
  const [errors, setErrors] = useState<{ label?: string; defaultType?: string; taxDeductible?: string; form?: string }>({});
  const busy = create.isPending || update.isPending;
  const chosenType = defaultType || firstActiveType;
  const typeOptions = formOptions(types, item && isCategory(item) ? { key: item.defaultType, label: catalogLabel(types, item.defaultType) } : null);
  const flagChanged = item !== null && !isCategory(item) && item.taxDeductible !== taxDeductible;

  const save = async () => {
    const trimmed = label.trim();
    if (!trimmed) return setErrors({ label: "Enter a label." });
    if (trimmed.length > 60) return setErrors({ label: "Keep it under 60 characters." });
    if (list === "categories" && !chosenType) return setErrors({ defaultType: "Choose a default type." });
    setErrors({});
    try {
      if (item) {
        const body: Record<string, unknown> = {};
        if (trimmed !== item.label) body.label = trimmed;
        if (isCategory(item) && chosenType !== item.defaultType) body.defaultType = chosenType;
        if (flagChanged) body.taxDeductible = taxDeductible;
        if (Object.keys(body).length > 0) {
          await update.mutateAsync({ key: item.key, body });
          toast.success(`Saved "${trimmed}"`);
        }
      } else {
        const created = await create.mutateAsync(list === "categories" ? { label: trimmed, defaultType: chosenType } : { label: trimmed, taxDeductible });
        toast.success(`Added ${words.one} "${trimmed}"`);
        onCreated?.(created);
      }
      onClose();
    } catch (err) {
      const message = errorText(err);
      const conflict = !item && onExists && err instanceof ApiError && err.status === 409 ? alreadyExists(message) : null;
      if (conflict) {
        onExists!({ label: trimmed, archived: conflict.archived });
        return;
      }
      const all = err instanceof ApiError ? err.messages : [message];
      const next: typeof errors = {};
      const rest: string[] = [];
      for (const m of all) {
        if (m.startsWith("defaultType")) next.defaultType = m;
        else if (m.includes("taxDeductible")) next.taxDeductible = m;
        else if (m.startsWith("label") || / named ".*" already exists/.test(m)) next.label = m;
        else rest.push(m);
      }
      if (rest.length) next.form = rest.join(". ");
      setErrors(next);
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      title={item ? `Edit "${item.label}"` : `Add ${words.one}`}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" form="expense-list-form" variant="primary" disabled={busy} aria-busy={busy || undefined}>
            {busy ? "Saving..." : item ? "Save changes" : `Add ${words.one}`}
          </Button>
        </>
      }
    >
      <form
        id="expense-list-form"
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {errors.form && <InlineError title={errors.form} />}
        <FormField label="Label" htmlFor="el-label" required error={errors.label} help="Shown on expenses and reports.">
          <Input id="el-label" autoFocus autoComplete="off" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} />
        </FormField>
        {list === "categories" ? (
          <FormField label="Default type" htmlFor="el-type" required error={errors.defaultType} help="Preselected on new expenses in this category.">
            <Select id="el-type" value={chosenType} onChange={(e) => setDefaultType(e.target.value)} disabled={!types}>
              {!types && <option value="">Loading types...</option>}
              {typeOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </FormField>
        ) : (
          <FormField
            label="Tax deductible"
            htmlFor="el-deductible"
            error={errors.taxDeductible}
            help={item?.builtIn ? "Built-in types keep this setting. Add a type instead." : "Counts in the Deductible total on the Expenses page."}
          >
            <span className="flex items-center gap-3">
              <Toggle id="el-deductible" checked={taxDeductible} onChange={setTaxDeductible} disabled={item?.builtIn} aria-label="Tax deductible" />
              <Small>{taxDeductible ? "Deductible" : "Not deductible"}</Small>
            </span>
          </FormField>
        )}
        {flagChanged && item && item.expenseCount > 0 && (
          <div role="note" className="rounded-card border border-border-subtle bg-warning-soft p-3 text-small text-text-primary">
            This also moves {item.expenseCount === 1 ? "1 past expense" : `${item.expenseCount} past expenses`} to the {taxDeductible ? "Deductible" : "Not deductible"} total, in every
            period.
          </div>
        )}
      </form>
    </Modal>
  );
}
