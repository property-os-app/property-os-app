import { useState } from "react";
import { Download, Eye, Paperclip, Plus, Trash2 } from "lucide-react";
import { Button, Caption, H3, Skeleton, Small } from "@/components/atoms";
import { Card, InlineError } from "@/components/molecules";
import { errorText } from "@/lib/api";
import { formatFileSize } from "@/lib/files";
import { formatTimestampDate } from "@/lib/format";
import { useAuth } from "@/features/auth/authContext";
import { DocumentDeleteDialog } from "@/features/documents/DocumentDeleteDialog";
import { DocumentUpload } from "@/features/documents/DocumentUpload";
import { canViewInBrowser, fileKind } from "@/features/documents/fileKind";
import { FileKindIcon } from "@/features/documents/FileKindIcon";
import { useDocuments } from "@/features/documents/hooks";
import { useDocumentActions } from "@/features/documents/useDocumentActions";
import { canDeleteExpenseDocument, canUploadExpenseDocument, EXPENSE_DOCUMENT_GROUPS, groupExpenseDocuments } from "@/features/expenses/documentRules";
import type { Document, DocumentRef } from "@/types/document";
import type { Expense } from "@/types/expense";

/**
 * The expense's documents on its Documents tab (GET /expenses/:id/documents), grouped: Invoices, Payment slips / receipts, Other.
 * Each row: icon, name, size · date · uploader, View (PDF and images only), Download, Delete (Owner: any; a manager: their
 * own uploads, never on a voided expense). "Add document" opens the upload form (category from the API's expense list).
 */
export function ExpenseDocuments({ expense }: { expense: Expense }) {
  const { me } = useAuth();
  const target: DocumentRef = { owner: "expenses", ownerId: expense.id };
  const docs = useDocuments(target);
  const actions = useDocumentActions();
  const [adding, setAdding] = useState(false);
  const [deleting, setDeleting] = useState<Document | null>(null);
  const canUpload = !!me && canUploadExpenseDocument(me, expense);
  const groups = groupExpenseDocuments(docs.data ?? []);

  return (
    <section className="flex flex-col gap-3" aria-labelledby="expense-docs-title">
      <div className="flex items-center justify-between gap-2">
        <H3 id="expense-docs-title">Documents</H3>
        {canUpload && !adding && (
          <Button size="sm" icon={<Plus size={16} strokeWidth={1.5} />} onClick={() => setAdding(true)}>
            Add document
          </Button>
        )}
      </div>

      {adding && (
        <Card padding="compact">
          <DocumentUpload target={target} defaultCategory="INVOICE" onUploaded={() => setAdding(false)} onCancel={() => setAdding(false)} />
        </Card>
      )}

      {docs.isPending ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-12" />
          <Skeleton className="h-12" />
        </div>
      ) : docs.isError ? (
        <InlineError title="Couldn't load the documents" description={errorText(docs.error)} onRetry={() => void docs.refetch()} />
      ) : docs.data.length === 0 ? (
        <div className="flex items-center gap-2 text-text-secondary">
          <Paperclip size={16} strokeWidth={1.5} aria-hidden />
          <Small>No invoices or payment slips yet.</Small>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {EXPENSE_DOCUMENT_GROUPS.filter((g) => groups[g.key].length > 0).map((g) => (
            <div key={g.key} className="flex flex-col gap-2">
              <Caption className="font-semibold uppercase tracking-wide">
                {g.title} ({groups[g.key].length})
              </Caption>
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {groups[g.key].map((d) => (
                  <li key={d.id} className="flex items-center gap-3 rounded-card border border-border-subtle p-2">
                    <FileKindIcon kind={fileKind(d.contentType)} />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-small font-medium text-text-primary" title={d.name}>
                        {d.name}
                      </span>
                      <Caption className="truncate">
                        {formatFileSize(d.sizeBytes)} · {formatTimestampDate(d.createdAt)} · {d.uploadedBy.email}
                      </Caption>
                    </div>
                    <div className="flex shrink-0 items-center">
                      {canViewInBrowser(d.contentType) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          icon={<Eye size={16} strokeWidth={1.5} />}
                          aria-label={`View ${d.name}`}
                          title="View"
                          disabled={actions.viewingId === d.id}
                          onClick={() => actions.onView(d)}
                        />
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        iconOnly
                        icon={<Download size={16} strokeWidth={1.5} />}
                        aria-label={`Download ${d.name}`}
                        title="Download"
                        disabled={actions.downloadingId === d.id}
                        onClick={() => actions.onDownload(d)}
                      />
                      {me && canDeleteExpenseDocument(me, expense, d) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          iconOnly
                          className="text-danger"
                          icon={<Trash2 size={16} strokeWidth={1.5} />}
                          aria-label={`Delete ${d.name}`}
                          title="Delete"
                          onClick={() => setDeleting(d)}
                        />
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      <DocumentDeleteDialog target={target} doc={deleting} onClose={() => setDeleting(null)} />
    </section>
  );
}
