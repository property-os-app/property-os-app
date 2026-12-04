import { useState, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router";
import { Ban, Check, Pencil, Receipt, Trash2, X } from "lucide-react";
import { Button, Display, H1, Skeleton, Small } from "@/components/atoms";
import { Card, EmptyState, InlineError, SectionCard, Tabs, toast } from "@/components/molecules";
import { usePageNav, usePageTitle } from "@/app/pageTitle";
import { ApiError, errorText } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatCurrency, formatDate } from "@/lib/format";
import { useAuth } from "@/features/auth/authContext";
import { ExpenseDeleteDialog } from "@/features/expenses/ExpenseDeleteDialog";
import { ExpenseDetailsTab } from "@/features/expenses/ExpenseDetailsTab";
import { ExpenseDocuments } from "@/features/expenses/ExpenseDocuments";
import { ExpenseFormModal } from "@/features/expenses/ExpenseFormModal";
import { ExpenseHistory } from "@/features/expenses/ExpenseHistory";
import { ExpenseStatusBadges, ExpenseTaxBadge, UnpaidBadge } from "@/features/expenses/ExpenseParts";
import { ExpenseTimeline } from "@/features/expenses/ExpenseTimeline";
import { useExpense, useExpenseAction } from "@/features/expenses/hooks";
import { expenseParent, type ExpensePageState } from "@/features/expenses/origin";
import { ReasonModal } from "@/features/expenses/ReasonModal";
import { BackBreadcrumb, PageSkeleton } from "@/features/shared/DetailParts";
import { useGoBack, useTabParam } from "@/features/shared/detailNav";
import { textLink } from "@/features/shared/linkClass";
import type { Expense } from "@/types/expense";

type Tab = "details" | "documents" | "history";
const TABS: Tab[] = ["details", "documents", "history"];

/** The parent crumb and Sidebar item from the router state (see `expenseParent`). */
function useParent() {
  const location = useLocation();
  return expenseParent(location.state as ExpensePageState | null);
}

/** [←] Parent › Current [✕]: the arrow, the crumb, the ✕ and Esc go back to where the page was opened from. */
function PageTop({ current }: { current: ReactNode }) {
  const { parent, nav, backInHistory } = useParent();
  usePageNav(nav);
  return <BackBreadcrumb parent={parent} current={current} backInHistory={backInHistory} />;
}

/**
 * /expenses/:id: one expense. Header card (amount, description, category · type, badges, the status notes, actions from
 * allowedActions) and Details / Documents / History tabs kept in ?tab=. 404 (deleted or out of scope): "Expense not found".
 */
export function ExpensePage() {
  const { id = "" } = useParams();
  const expense = useExpense(id);
  usePageTitle(expense.data ? `Expense ${expense.data.expenseNumber}` : undefined);

  if (expense.error instanceof ApiError && expense.error.status === 404) {
    return (
      <>
        <PageTop current="Not found" />
        <Card padding="none">
          <EmptyState
            icon={<Receipt strokeWidth={1.5} />}
            title="Expense not found"
            description="It was deleted, or it isn't on one of your properties. Deleted expenses only show in the audit log."
            action={
              <Link to="/expenses" className={textLink}>
                Back to Expenses
              </Link>
            }
          />
        </Card>
      </>
    );
  }
  if (expense.isError) {
    return (
      <>
        <PageTop current="Expense" />
        <InlineError title="Couldn't load the expense" description={errorText(expense.error)} onRetry={() => void expense.refetch()} />
      </>
    );
  }
  if (expense.isPending) return <PageSkeleton top={<PageTop current={<Skeleton className="inline-block h-3 w-24" />} />} tiles={0} />;
  return <ExpenseDetailView key={expense.data.id} expense={expense.data} />;
}

function Note({ tone, children }: { tone: "warning" | "danger" | "neutral"; children: ReactNode }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1 rounded-card border border-border-subtle p-3 text-small text-text-primary",
        tone === "warning" && "bg-warning-soft",
        tone === "danger" && "bg-danger-soft",
        tone === "neutral" && "bg-surface-2",
      )}
    >
      {children}
    </div>
  );
}

function ExpenseDetailView({ expense: e }: { expense: Expense }) {
  const { me } = useAuth();
  const isOwner = me?.role === "OWNER";
  const mine = e.createdById === me?.id;
  const { parent, backInHistory } = useParent();
  const { goBack } = useGoBack(parent, backInHistory);
  const [tab, setTab] = useTabParam(TABS);
  const action = useExpenseAction();
  const [editing, setEditing] = useState(false);
  const [reasonFor, setReasonFor] = useState<"reject" | "void" | null>(null);
  const [deleting, setDeleting] = useState(false);
  const can = e.allowedActions;

  const approve = () =>
    action.mutate(
      { id: e.id, action: "approve" },
      { onSuccess: (saved) => toast.success(`Expense ${saved.expenseNumber} approved`), onError: (err) => toast.error(errorText(err)) },
    );
  const approving = action.isPending && action.variables?.action === "approve";

  return (
    <>
      <PageTop current={e.expenseNumber} />

      <Card padding="none">
        <div className="flex flex-col gap-4 p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 flex-col gap-1">
              <Display className={cn("tabular", e.voided && "text-text-muted line-through")}>{formatCurrency(e.amount)}</Display>
              <H1 className="break-words">{e.description}</H1>
              <Small>
                {e.expenseNumber} · {formatDate(e.date)} · {e.categoryLabel} · {e.typeLabel}
              </Small>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <ExpenseStatusBadges expense={e} />
                <ExpenseTaxBadge expense={e} />
                <UnpaidBadge expense={e} />
              </div>
            </div>
            {/* Phones: the buttons fill the width, two per row, 44px tall. Approve (the primary) last. */}
            {(can.delete || can.void || can.edit || can.reject || can.approve) && (
              <div className="flex flex-wrap items-center gap-2 max-md:[&>*]:h-11 max-md:[&>*]:min-w-[calc(50%-0.25rem)] max-md:[&>*]:flex-1 lg:shrink-0 lg:justify-end">
                {can.delete && (
                  <Button variant="ghost" icon={<Trash2 size={16} strokeWidth={1.5} />} onClick={() => setDeleting(true)}>
                    Delete
                  </Button>
                )}
                {can.void && (
                  <Button variant="ghost" className="text-danger" icon={<Ban size={16} strokeWidth={1.5} />} onClick={() => setReasonFor("void")}>
                    Void
                  </Button>
                )}
                {can.edit && (
                  <Button variant={can.approve ? "secondary" : "primary"} icon={<Pencil size={16} strokeWidth={1.5} />} onClick={() => setEditing(true)}>
                    Edit
                  </Button>
                )}
                {can.reject && (
                  <Button icon={<X size={16} strokeWidth={1.5} />} onClick={() => setReasonFor("reject")}>
                    Reject
                  </Button>
                )}
                {can.approve && (
                  <Button variant="primary" icon={<Check size={16} strokeWidth={1.5} />} onClick={approve} disabled={action.isPending} aria-busy={approving || undefined}>
                    {approving ? "Approving..." : "Approve"}
                  </Button>
                )}
              </div>
            )}
          </div>

          {e.status === "PENDING_APPROVAL" && mine && !can.approve && (
            <Note tone="warning">
              <span className="font-semibold">Pending approval – waiting for the owner</span>
              <span className="text-text-secondary">It counts in totals once approved. You can still edit or delete it.</span>
            </Note>
          )}
          {e.status === "REJECTED" && (
            <Note tone="danger">
              <span className="font-semibold">Rejected{e.rejectedBy ? ` by ${e.rejectedBy.name}` : ""}</span>
              {e.rejectionReason && <span>Reason: {e.rejectionReason}</span>}
              {can.edit && mine && <span className="text-text-secondary">Edit and save it to send it for approval again, or delete it.</span>}
            </Note>
          )}
          {e.voided && (
            <Note tone="neutral">
              <span className="font-semibold">Voided: no longer counts in totals</span>
              {e.voidReason && <span>Reason: {e.voidReason}</span>}
            </Note>
          )}
        </div>
        <div className="px-6">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            className="border-b-0"
            tabs={[
              { value: "details", label: "Details" },
              { value: "documents", label: "Documents", count: e.documentCount },
              { value: "history", label: "History" },
            ]}
          />
        </div>
      </Card>

      {tab === "details" ? (
        <ExpenseDetailsTab expense={e} onShowDocuments={() => setTab("documents")} />
      ) : tab === "documents" ? (
        <Card>
          <div className="flex flex-col gap-3">
            <ExpenseDocuments expense={e} />
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SectionCard title="Approval" subtitle="Recorded, approved, rejected or voided">
            <ExpenseTimeline expense={e} />
          </SectionCard>
          {isOwner && (
            <SectionCard title="Changes" subtitle="Every edit, from the audit log">
              <ExpenseHistory expenseId={e.id} />
            </SectionCard>
          )}
        </div>
      )}

      {editing && <ExpenseFormModal expense={e} onClose={() => setEditing(false)} />}
      {reasonFor && (
        <ReasonModal
          title={reasonFor === "void" ? `Void expense ${e.expenseNumber}` : `Reject expense ${e.expenseNumber}`}
          description={`${formatCurrency(e.amount)} · ${formatDate(e.date)}`}
          intro={
            reasonFor === "void"
              ? "A voided expense stays on record but stops counting in totals. Voiding is permanent and it can't be edited afterwards."
              : `${e.createdBy.name} sees the reason and can edit and resubmit it, or delete it.`
          }
          confirmLabel={reasonFor === "void" ? "Void expense" : "Reject expense"}
          busyLabel={reasonFor === "void" ? "Voiding..." : "Rejecting..."}
          danger={reasonFor === "void"}
          onConfirm={async (reason) => {
            const saved = await action.mutateAsync({ id: e.id, action: reasonFor, reason });
            toast.success(`Expense ${saved.expenseNumber} ${reasonFor === "void" ? "voided" : "rejected"}`);
          }}
          onClose={() => setReasonFor(null)}
        />
      )}
      <ExpenseDeleteDialog expense={deleting ? e : null} onClose={() => setDeleting(false)} onDeleted={goBack} />
    </>
  );
}
