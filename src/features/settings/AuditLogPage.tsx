import { useState } from "react";
import { Link, Navigate } from "react-router";
import { Badge, Button, Caption, H2, Input, Select, Small } from "@/components/atoms";
import { Card, FilterChip, FormField } from "@/components/molecules";
import { CardList, DataTable, Pagination, Toolbar, type Column } from "@/components/organisms";
import { errorText } from "@/lib/api";
import { useIsMobile } from "@/lib/useIsMobile";
import { serverPageSummary } from "@/lib/useServerTable";
import { useAuth } from "@/features/auth/authContext";
import { expensePath, type ExpensePageState } from "@/features/expenses/origin";
import { timestampText } from "@/features/maintenance/ticketText";
import { textLink } from "@/features/shared/linkClass";
import { AuditEntryDetails } from "@/features/settings/AuditEntryDetails";
import { auditActionLabel, auditRecordNumber, type AuditLookup } from "@/features/settings/auditText";
import { useAuditLog } from "@/features/settings/hooks";
import { SettingsFrame } from "@/features/settings/SettingsFrame";
import { useAuditLookup } from "@/features/settings/useAuditLookup";
import type { AuditLogEntry, AuditLogQuery } from "@/types/auditLog";

const PAGE_SIZE = 25;
/** The record types the log has today (the API takes any string). */
const ENTITY_TYPES = [
  { value: "Expense", label: "Expenses" },
  { value: "Payment", label: "Payments" },
  { value: "PaymentRefund", label: "Refunds" },
  { value: "Charge", label: "Charges" },
  { value: "Property", label: "Property values" },
];

/** /settings/audit-log (Owner only; anyone else goes to General). */
export function AuditLogPage() {
  const { me } = useAuth();
  if (me?.role !== "OWNER") return <Navigate to="/settings" replace />;
  return <AuditLogContent />;
}

/** "Edited" (info) or "Deleted" (danger) as a badge with its text. */
function ActionBadge({ action }: { action: string }) {
  return <Badge tone={action.endsWith(".deleted") ? "danger" : "info"}>{auditActionLabel(action)}</Badge>;
}

/** The record: its number, linking to the expense while it exists (a property: its name and page); "(deleted)" after a delete. */
function RecordCell({ entry, onOnly }: { entry: AuditLogEntry; onOnly: (entry: AuditLogEntry) => void }) {
  const number = auditRecordNumber(entry) ?? entry.entityType;
  const deleted = entry.action.endsWith(".deleted");
  return (
    <span className="flex flex-col items-start gap-0.5">
      {entry.entityType === "Expense" && !deleted ? (
        <Link to={expensePath(entry.entityId)} state={{ from: "audit-log" } satisfies ExpensePageState} className={textLink} onClick={(e) => e.stopPropagation()}>
          {number}
        </Link>
      ) : entry.entityType === "Property" ? (
        <Link to={`/properties/${encodeURIComponent(entry.entityId)}`} className={`${textLink} whitespace-normal break-words`} onClick={(e) => e.stopPropagation()}>
          {number}
        </Link>
      ) : (
        <span className="text-text-primary">
          {number}
          {deleted && <span className="text-text-secondary"> (deleted)</span>}
        </span>
      )}
      <button type="button" className="cursor-pointer border-0 bg-transparent p-0 text-caption text-text-secondary underline-offset-2 hover:underline" onClick={() => onOnly(entry)}>
        Only this record
      </button>
    </span>
  );
}

/**
 * The Owner's changes (GET /audit-log), newest first, 25 per page. Filters: record type, From / To (inclusive days),
 * "Only this record" (entityId, also for deleted ones). Rows: when, who, action, record and the changes ("from → to",
 * or the deleted expense and its documents). DataTable from md, cards on phones.
 */
function AuditLogContent() {
  const isMobile = useIsMobile();
  const lookup = useAuditLookup();
  const [entityType, setEntityType] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [record, setRecord] = useState<{ id: string; label: string } | null>(null);
  const [page, setPage] = useState(1);

  const query: AuditLogQuery = { page, pageSize: PAGE_SIZE };
  if (entityType) query.entityType = entityType;
  if (record) query.entityId = record.id;
  if (from) query.from = from;
  if (to) query.to = to;
  const reversed = !!from && !!to && from > to;
  const log = useAuditLog(query, { enabled: !reversed });

  const rows = log.data?.items ?? [];
  const filtered = !!(entityType || from || to || record);
  const state: "loading" | "error" | "empty" | "ideal" = log.isError && !log.data ? "error" : log.isPending ? "loading" : rows.length === 0 ? "empty" : "ideal";
  const totalPages = log.data?.totalPages ?? 0;
  const clear = () => {
    setEntityType("");
    setFrom("");
    setTo("");
    setRecord(null);
    setPage(1);
  };
  const onOnly = (e: AuditLogEntry) => {
    setRecord({ id: e.entityId, label: auditRecordNumber(e) ?? e.entityId });
    setEntityType(e.entityType);
    setPage(1);
  };

  const empty = filtered
    ? { title: "No changes match your filters", description: "Try other dates or clear the filters.", action: <Button onClick={clear}>Clear filters</Button> }
    : { title: "No changes yet", description: "Edits and deletes of expenses and payments, and property value changes, show here." };
  const error = { title: "Couldn't load the audit log", description: log.isError ? errorText(log.error) : undefined, onRetry: () => void log.refetch() };
  const footer =
    log.data && totalPages > 1 ? <Pagination page={page} pageCount={totalPages} onPageChange={setPage} summary={serverPageSummary(page, PAGE_SIZE, log.data.totalItems)} /> : undefined;

  const columns: Column<AuditLogEntry>[] = [
    // "Who" under "when" and a wrapping Changes column, so the table fits the settings column without sideways scroll.
    {
      key: "when",
      header: "When / who",
      cell: (e) => (
        <span className="flex flex-col">
          <span className="tabular">{timestampText(e.createdAt)}</span>
          <Caption>{e.user.name}</Caption>
        </span>
      ),
    },
    { key: "action", header: "Action", cell: (e) => <ActionBadge action={e.action} /> },
    { key: "record", header: "Record", cell: (e) => <RecordCell entry={e} onOnly={onOnly} /> },
    { key: "changes", header: "Changes", className: "min-w-44 whitespace-normal py-2", cell: (e) => <Changes entry={e} lookup={lookup} /> },
  ];

  return (
    <SettingsFrame active="audit-log">
      <div className="flex flex-col gap-1">
        <H2>Audit log</H2>
        <Small>Every edit and delete of expenses, payments, refunds, charge adjustments and property values, newest first. Deleted records can only be seen here.</Small>
      </div>

      <Toolbar>
        <FormField label="Record type" htmlFor="audit-type" className="w-full sm:w-44">
          <Select
            id="audit-type"
            value={entityType}
            onChange={(e) => {
              setEntityType(e.target.value);
              setRecord(null);
              setPage(1);
            }}
          >
            <option value="">All records</option>
            {ENTITY_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="From" htmlFor="audit-from" className="w-[calc(50%-6px)] sm:w-44">
          <Input
            id="audit-from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </FormField>
        <FormField label="To" htmlFor="audit-to" className="w-[calc(50%-6px)] sm:w-44" error={reversed ? "Choose a day on or after From." : undefined}>
          <Input
            id="audit-to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </FormField>
        {record && (
          <FilterChip active onRemove={() => setRecord(null)} className="self-end">
            Record {record.label}
          </FilterChip>
        )}
        {filtered && (
          <Button variant="ghost" onClick={clear} className="self-end">
            Clear all
          </Button>
        )}
      </Toolbar>

      <div aria-busy={log.isPlaceholderData || undefined} className={log.isPlaceholderData ? "opacity-70 transition-opacity" : "transition-opacity"}>
        {isMobile ? (
          <CardList
            rows={rows}
            rowKey={(e) => e.id}
            state={state}
            empty={empty}
            error={error}
            footer={footer}
            caption="Audit log"
            renderCard={(e) => (
              <Card padding="compact" className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <ActionBadge action={e.action} />
                  <Caption>{timestampText(e.createdAt)}</Caption>
                </div>
                <Small className="text-text-primary">By {e.user.name}</Small>
                <RecordCell entry={e} onOnly={onOnly} />
                <Changes entry={e} lookup={lookup} />
              </Card>
            )}
          />
        ) : (
          <DataTable columns={columns} rows={rows} rowKey={(e) => e.id} state={state} empty={empty} error={error} footer={footer} caption="Audit log" />
        )}
      </div>
    </SettingsFrame>
  );
}

function Changes({ entry, lookup }: { entry: AuditLogEntry; lookup: AuditLookup }) {
  return <AuditEntryDetails entry={entry} lookup={lookup} />;
}
