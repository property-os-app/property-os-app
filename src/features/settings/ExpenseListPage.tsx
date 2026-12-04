import { useState } from "react";
import { Navigate } from "react-router";
import { ArrowDown, ArrowUp, ListOrdered, Plus } from "lucide-react";
import { Badge, Button, Checkbox, H2, Input, Select, Skeleton, Small, Toggle } from "@/components/atoms";
import { Card, EmptyState, FormField, InlineError, KebabMenu, toast, type MenuItem } from "@/components/molecules";
import { Modal } from "@/components/organisms";
import { ApiError, errorText } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/features/auth/authContext";
import { catalogLabel, formOptions } from "@/features/expenses/catalog";
import { useExpenseCategories, useExpenseTypes } from "@/features/expenses/hooks";
import { LIST_WORDS, moveKey, suggestsArchive, usageText } from "@/features/settings/expenseLists";
import { useArchiveListItem, useCreateListItem, useDeleteListItem, useReorderList, useUpdateListItem } from "@/features/settings/hooks";
import { SettingsFrame } from "@/features/settings/SettingsFrame";
import type { ExpenseCategoryItem, ExpenseListKind, ExpenseTypeItem } from "@/types/expense";

type Item = ExpenseCategoryItem | ExpenseTypeItem;
const isCategory = (item: Item): item is ExpenseCategoryItem => "defaultType" in item;

/** /settings/expense-categories (Owner only). */
export function ExpenseCategoriesPage() {
  return <OwnerOnly list="categories" />;
}

/** /settings/expense-types (Owner only). */
export function ExpenseTypesPage() {
  return <OwnerOnly list="types" />;
}

function OwnerOnly({ list }: { list: ExpenseListKind }) {
  const { me } = useAuth();
  if (me?.role !== "OWNER") return <Navigate to="/settings" replace />;
  return <ExpenseListContent key={list} list={list} />;
}

/**
 * One of the two lists the Owner edits (GET /expenses/{list}?includeArchived=true): ordered rows with up / down (saved
 * with PUT /order, every key), label, "Built-in", the default type (categories) or Deductible (types), the expense count,
 * and a menu: Edit, Archive / Unarchive, Delete (custom items; a 409 offers "Archive instead"). Archived rows only with
 * "Show archived", dimmed. Server messages are shown as they come.
 */
function ExpenseListContent({ list }: { list: ExpenseListKind }) {
  const words = LIST_WORDS[list];
  const categories = useExpenseCategories({ includeArchived: true });
  const types = useExpenseTypes({ includeArchived: true });
  const query = list === "categories" ? categories : types;
  const reorder = useReorderList(list);
  const archive = useArchiveListItem(list);
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState<Item | "new" | null>(null);
  const [deleting, setDeleting] = useState<Item | null>(null);

  const all: Item[] = query.data ?? [];
  const archivedCount = all.filter((i) => i.archived).length;
  const visible = showArchived ? all : all.filter((i) => !i.archived);
  const visibleKeys = visible.map((i) => i.key);

  const move = (item: Item, direction: "up" | "down") => {
    const keys = moveKey(
      all.map((i) => i.key),
      visibleKeys,
      item.key,
      direction,
    );
    if (keys) reorder.mutate(keys, { onError: (err) => toast.error(`Couldn't save the order. ${errorText(err)}`) });
  };

  const setArchived = (item: Item, value: boolean) =>
    archive.mutate(
      { key: item.key, archive: value },
      {
        onSuccess: () => toast.success(`${value ? "Archived" : "Unarchived"} "${item.label}"`),
        onError: (err) => toast.error(errorText(err)),
      },
    );

  const secondLine = (item: Item) =>
    isCategory(item) ? (
      <Small>
        Default type: {catalogLabel(types.data, item.defaultType)} · {usageText(item.expenseCount)}
      </Small>
    ) : (
      <span className="flex flex-wrap items-center gap-2">
        <Badge tone={item.taxDeductible ? "success" : "neutral"}>{item.taxDeductible ? "Deductible" : "Not deductible"}</Badge>
        <Small>{usageText(item.expenseCount)}</Small>
      </span>
    );

  return (
    <SettingsFrame active={list === "categories" ? "expense-categories" : "expense-types"}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <H2>{words.title}</H2>
          <Small>
            {list === "categories"
              ? "The categories offered on expenses, in this order. Each has a default type."
              : "The tax treatment of an expense. The deductible split on the Expenses page follows these settings."}
          </Small>
        </div>
        <Button variant="primary" icon={<Plus size={16} strokeWidth={1.5} />} onClick={() => setEditing("new")}>
          Add {words.one}
        </Button>
      </div>

      <div>
        <Checkbox label={`Show archived (${archivedCount})`} checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} disabled={archivedCount === 0 && !showArchived} />
      </div>

      <Card padding="none">
        {query.isPending ? (
          <div className="flex flex-col gap-3 p-4">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : query.isError ? (
          <div className="p-4">
            <InlineError title={`Couldn't load the ${words.many}`} description={errorText(query.error)} onRetry={() => void query.refetch()} />
          </div>
        ) : visible.length === 0 ? (
          <EmptyState icon={<ListOrdered strokeWidth={1.5} />} title={`No ${words.many}`} description={`Add a ${words.one} to offer it on expenses.`} />
        ) : (
          <ol className="m-0 flex list-none flex-col p-0" aria-label={words.title}>
            {visible.map((item, i) => {
              const menu: MenuItem[] = [
                { label: "Edit", onSelect: () => setEditing(item) },
                { label: item.archived ? "Unarchive" : "Archive", onSelect: () => setArchived(item, !item.archived), disabled: archive.isPending },
                ...(item.builtIn ? [] : [{ label: "Delete", destructive: true, onSelect: () => setDeleting(item) }]),
              ];
              return (
                <li key={item.key} className={cn("flex items-center gap-3 px-3 py-3 md:px-4", i > 0 && "border-t border-border-subtle")}>
                  <div className="flex shrink-0 flex-col md:flex-row">
                    <Button
                      variant="ghost"
                      size="sm"
                      iconOnly
                      icon={<ArrowUp size={16} strokeWidth={1.5} />}
                      aria-label={`Move ${item.label} up`}
                      disabled={i === 0 || reorder.isPending}
                      onClick={() => move(item, "up")}
                    />
                    <Button
                      variant="ghost"
                      size="sm"
                      iconOnly
                      icon={<ArrowDown size={16} strokeWidth={1.5} />}
                      aria-label={`Move ${item.label} down`}
                      disabled={i === visible.length - 1 || reorder.isPending}
                      onClick={() => move(item, "down")}
                    />
                  </div>
                  <div className={cn("flex min-w-0 flex-1 flex-col gap-1", item.archived && "opacity-60")}>
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="text-body font-semibold break-words text-text-primary">{item.label}</span>
                      {item.builtIn && <Badge tone="neutral">Built-in</Badge>}
                      {item.archived && <Badge tone="warning">Archived</Badge>}
                    </span>
                    {secondLine(item)}
                  </div>
                  <KebabMenu items={menu} label={`Actions for ${item.label}`} />
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      {editing && (
        <ListItemModal
          list={list}
          item={editing === "new" ? null : editing}
          types={types.data}
          onClose={() => setEditing(null)}
        />
      )}
      {deleting && <DeleteItemModal list={list} item={deleting} onClose={() => setDeleting(null)} />}
    </SettingsFrame>
  );
}

/** Add or edit: Label, plus Default type (categories, active types) or "Tax deductible" (types; fixed on built-ins, with a warning when a used custom type changes). */
function ListItemModal({ list, item, types, onClose }: { list: ExpenseListKind; item: Item | null; types: ExpenseTypeItem[] | undefined; onClose: () => void }) {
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
        await create.mutateAsync(list === "categories" ? { label: trimmed, defaultType: chosenType } : { label: trimmed, taxDeductible });
        toast.success(`Added ${words.one} "${trimmed}"`);
      }
      onClose();
    } catch (err) {
      const message = errorText(err);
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

/** "Delete {label}?": a 409 that says to archive instead shows the message and an "Archive instead" button. */
function DeleteItemModal({ list, item, onClose }: { list: ExpenseListKind; item: Item; onClose: () => void }) {
  const del = useDeleteListItem(list);
  const archive = useArchiveListItem(list);
  const message = del.isError ? errorText(del.error) : archive.isError ? errorText(archive.error) : null;
  const offerArchive = del.isError && suggestsArchive(errorText(del.error)) && !item.archived;
  const busy = del.isPending || archive.isPending;

  return (
    <Modal
      open
      mobile="sheet"
      onOpenChange={(open) => !open && !busy && onClose()}
      title={`Delete "${item.label}"?`}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          {offerArchive ? (
            <Button
              variant="primary"
              disabled={busy}
              onClick={() =>
                archive.mutate(
                  { key: item.key, archive: true },
                  {
                    onSuccess: () => {
                      toast.success(`Archived "${item.label}"`);
                      onClose();
                    },
                  },
                )
              }
            >
              {archive.isPending ? "Archiving..." : "Archive instead"}
            </Button>
          ) : (
            <Button
              variant="danger"
              disabled={busy || del.isError}
              onClick={() =>
                del.mutate(item.key, {
                  onSuccess: () => {
                    toast.success(`Deleted "${item.label}"`);
                    onClose();
                  },
                })
              }
            >
              {del.isPending ? "Deleting..." : "Delete"}
            </Button>
          )}
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <Small>It is removed from the list for good. Only {LIST_WORDS[list].many} that no expense uses can be deleted; archive the others to hide them.</Small>
        {message && <InlineError title={message} description={offerArchive ? "Archiving hides it from new expenses; old ones keep it." : undefined} />}
      </div>
    </Modal>
  );
}
