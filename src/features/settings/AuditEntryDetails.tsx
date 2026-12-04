import { Small } from "@/components/atoms";
import { auditChangeLines, deletedSummary, type AuditLookup } from "@/features/settings/auditText";
import type { AuditLogEntry } from "@/types/auditLog";

/**
 * What one audit entry changed: "Amount: $52.50 → $45.00" per field (expense.updated), or the deleted expense and its
 * document names (expense.deleted). Nothing for entries it can't read.
 */
export function AuditEntryDetails({ entry, lookup }: { entry: AuditLogEntry; lookup: AuditLookup }) {
  const lines = auditChangeLines(entry, lookup);
  const deleted = deletedSummary(entry);
  if (lines.length > 0)
    return (
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
        {lines.map((l) => (
          <li key={l.field} className="text-small break-words text-text-secondary">
            <span className="font-medium text-text-primary">{l.label}:</span> <span className="tabular">{l.from}</span> → <span className="tabular text-text-primary">{l.to}</span>
          </li>
        ))}
      </ul>
    );
  if (deleted)
    return (
      <div className="flex flex-col gap-0.5">
        <Small className="break-words">{deleted.text}</Small>
        <Small className="break-words">
          {deleted.documents.length === 0 ? "No documents." : `Documents deleted with it: ${deleted.documents.join(", ")}`}
        </Small>
      </div>
    );
  return null;
}
