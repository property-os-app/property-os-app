import { Caption, Skeleton, Small } from "@/components/atoms";
import { InlineError } from "@/components/molecules";
import { errorText } from "@/lib/api";
import { timestampText } from "@/features/maintenance/ticketText";
import { AuditEntryDetails } from "@/features/settings/AuditEntryDetails";
import { auditActionLabel } from "@/features/settings/auditText";
import { useAuditLog } from "@/features/settings/hooks";
import { useAuditLookup } from "@/features/settings/useAuditLookup";

/** The newest 50 changes; older ones are on Settings → Audit log. */
const HISTORY_PAGE_SIZE = 50;

/**
 * The Owner's edits of one expense from the audit log (GET /audit-log?entityType=Expense&entityId=…), newest first:
 * "Edited by Owner · Dec 4, 2026, 3:05 PM" with each field "from → to". Owner only (the caller hides it for managers).
 */
export function ExpenseHistory({ expenseId }: { expenseId: string }) {
  const log = useAuditLog({ entityType: "Expense", entityId: expenseId, page: 1, pageSize: HISTORY_PAGE_SIZE });
  const lookup = useAuditLookup();

  if (log.isPending) return <Skeleton className="h-12" />;
  if (log.isError) return <InlineError title="Couldn't load the changes" description={errorText(log.error)} onRetry={() => void log.refetch()} />;
  const items = log.data.items;
  if (items.length === 0) return <Small>No changes since it was recorded.</Small>;
  return (
    <ol className="m-0 flex list-none flex-col gap-3 border-l border-border-subtle p-0 pl-4" aria-label="Changes">
      {items.map((entry) => (
        <li key={entry.id} className="flex flex-col gap-1">
          <Small className="font-semibold text-text-primary">
            {auditActionLabel(entry.action)} by {entry.user.name}
          </Small>
          <Caption>{timestampText(entry.createdAt)}</Caption>
          <AuditEntryDetails entry={entry} lookup={lookup} />
        </li>
      ))}
      {log.data.totalItems > items.length && <Caption>Showing the newest {items.length}. See Settings → Audit log for the rest.</Caption>}
    </ol>
  );
}
