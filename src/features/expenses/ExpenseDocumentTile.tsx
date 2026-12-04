import { useState, type ReactNode } from "react";
import { Download, Eye, Plus } from "lucide-react";
import { Button, Skeleton } from "@/components/atoms";
import { IconTile } from "@/components/molecules";
import { Modal } from "@/components/organisms";
import { cn } from "@/lib/cn";
import { plural } from "@/lib/labels";
import { useAuth } from "@/features/auth/authContext";
import { DocumentUpload } from "@/features/documents/DocumentUpload";
import { canViewInBrowser } from "@/features/documents/fileKind";
import { useDocuments } from "@/features/documents/hooks";
import { useDocumentActions } from "@/features/documents/useDocumentActions";
import { canUploadExpenseDocument, groupExpenseDocuments } from "@/features/expenses/documentRules";
import { textLink } from "@/features/shared/linkClass";
import type { DocumentRef } from "@/types/document";
import type { Expense } from "@/types/expense";

const KINDS = {
  INVOICE: { label: "Invoices", one: "invoice", add: "Add invoice" },
  PAYMENT_PROOF: { label: "Payment slips", one: "payment slip", add: "Add payment slip" },
} as const;

/**
 * Details-tab tile for one document category of the expense (GET /expenses/:id/documents, the same query as the Documents
 * tab): the count, the newest file with View (PDF / images) and Download, "+N more in Documents", and "+ Add …" (the upload
 * form with that category preselected; same rule as the Documents tab). "None yet" when empty.
 */
export function ExpenseDocumentTile({
  expense,
  category,
  icon,
  onShowDocuments,
  className,
}: {
  expense: Expense;
  category: keyof typeof KINDS;
  icon: ReactNode;
  onShowDocuments: () => void;
  className?: string;
}) {
  const { me } = useAuth();
  const kind = KINDS[category];
  const target: DocumentRef = { owner: "expenses", ownerId: expense.id };
  const docs = useDocuments(target);
  const actions = useDocumentActions();
  const [adding, setAdding] = useState(false);
  const canUpload = !!me && canUploadExpenseDocument(me, expense);
  const list = docs.data ? groupExpenseDocuments(docs.data)[category] : [];
  const newest = list[0];
  const more = list.length - 1;

  const value = docs.isPending ? (
    <Skeleton className="h-4 w-24" />
  ) : docs.isError ? (
    <span className="font-medium text-text-muted">Couldn't load</span>
  ) : list.length === 0 ? (
    <span className="text-text-muted">None yet</span>
  ) : (
    plural(list.length, kind.one)
  );

  const note = (
    <span className="flex flex-col items-start gap-1">
      {docs.isError && (
        <button type="button" className={textLink} onClick={() => void docs.refetch()}>
          Retry
        </button>
      )}
      {newest && (
        <span className="max-w-full truncate text-text-secondary" title={newest.name}>
          {newest.name}
        </span>
      )}
      {more > 0 && (
        <button type="button" className={cn(textLink, "text-caption")} onClick={onShowDocuments}>
          +{more} more in Documents
        </button>
      )}
      {canUpload && (
        <button type="button" className={cn(textLink, "inline-flex items-center gap-1 text-caption")} onClick={() => setAdding(true)}>
          <Plus size={14} strokeWidth={2} aria-hidden />
          {kind.add}
        </button>
      )}
    </span>
  );

  const action = newest ? (
    <>
      {canViewInBrowser(newest.contentType) && (
        <Button
          variant="ghost"
          size="sm"
          iconOnly
          icon={<Eye size={16} strokeWidth={1.5} />}
          aria-label={`View ${newest.name}`}
          title="View"
          disabled={actions.viewingId === newest.id}
          onClick={() => actions.onView(newest)}
        />
      )}
      <Button
        variant="ghost"
        size="sm"
        iconOnly
        icon={<Download size={16} strokeWidth={1.5} />}
        aria-label={`Download ${newest.name}`}
        title="Download"
        disabled={actions.downloadingId === newest.id}
        onClick={() => actions.onDownload(newest)}
      />
    </>
  ) : undefined;

  return (
    <>
      <IconTile icon={icon} label={kind.label} value={value} note={note} action={action} className={className} />
      {adding && (
        <Modal open onOpenChange={(open) => !open && setAdding(false)} title={kind.add} description={`Expense ${expense.expenseNumber}`}>
          <DocumentUpload target={target} defaultCategory={category} onUploaded={() => setAdding(false)} onCancel={() => setAdding(false)} />
        </Modal>
      )}
    </>
  );
}
