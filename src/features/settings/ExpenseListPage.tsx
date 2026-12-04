import { useState } from "react";
import { Navigate } from "react-router";
import { ArrowDown, ArrowUp, ListOrdered, Plus } from "lucide-react";
import { Badge, Button, Checkbox, H2, Skeleton, Small } from "@/components/atoms";
import { Card, EmptyState, InlineError, KebabMenu, toast, type MenuItem } from "@/components/molecules";
import { Modal } from "@/components/organisms";
import { errorText } from "@/lib/api";
import { cn } from "@/lib/cn";
import { useAuth } from "@/features/auth/authContext";
import { catalogLabel } from "@/features/expenses/catalog";
import { useExpenseCategories, useExpenseTypes } from "@/features/expenses/hooks";
import { isCategory, LIST_WORDS, moveKey, suggestsArchive, usageText } from "@/features/settings/expenseLists";
import { ListItemModal } from "@/features/settings/ListItemModal";
import { useArchiveListItem, useDeleteListItem, useReorderList } from "@/features/settings/hooks";
import { SettingsFrame } from "@/features/settings/SettingsFrame";
import type { ExpenseCategoryItem, ExpenseListKind, ExpenseTypeItem } from "@/types/expense";

type Item = ExpenseCategoryItem | ExpenseTypeItem;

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
