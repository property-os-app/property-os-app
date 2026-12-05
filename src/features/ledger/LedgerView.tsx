import { useEffect, useMemo, useState } from "react";
import { Ban, Paperclip, Pencil, RotateCcw, SlidersHorizontal, Trash2, Undo2 } from "lucide-react";
import { Badge, Button, Caption, Dash, Num } from "@/components/atoms";
import { KebabMenu, ListCard, SegmentedControl, type MenuItem, type Segment } from "@/components/molecules";
import { CardList, DataTable, type Column } from "@/components/organisms";
import { errorText } from "@/lib/api";
import { cn } from "@/lib/cn";
import { currentMonthUTC, formatCurrency, formatDate } from "@/lib/format";
import { paymentMethodLabel, plural } from "@/lib/labels";
import { useIsMobile } from "@/lib/useIsMobile";
import { textLink } from "@/features/shared/linkClass";
import { AddChargeModal } from "@/features/ledger/AddChargeModal";
import { AdjustChargeModal } from "@/features/ledger/AdjustChargeModal";
import { useLedger } from "@/features/ledger/hooks";
import { allocationOf } from "@/features/ledger/cards";
import { BalanceText, PaidLine } from "@/features/ledger/LedgerParts";
import { LedgerMonths } from "@/features/ledger/LedgerMonths";
import { DeletePaymentDialog, DeleteRefundDialog } from "@/features/ledger/LedgerDeleteDialogs";
import { DEPOSIT_NOTE, entryActions, isDepositPayment, refundedNote, type EntryAction, type LedgerRights } from "@/features/ledger/paymentActions";
import { entryAnchor, useLedgerParams, type LedgerViewMode } from "@/features/ledger/ledgerParam";
import { PaymentFilesDrawer } from "@/features/ledger/PaymentFilesDrawer";
import { RecordPaymentModal } from "@/features/ledger/RecordPaymentModal";
import { RefundModal } from "@/features/ledger/RefundModal";
import { leasePaymentTarget } from "@/features/ledger/targets";
import { prefillFromEntry, type ChargePrefill, type PaymentPrefill } from "@/features/ledger/reenter";
import { VoidEntryModal } from "@/features/ledger/VoidEntryModal";
import type { Lease } from "@/types/lease";
import type { LedgerEntry } from "@/types/ledger";

/** A row's title: the charge's description, "Deposit applied" for a DEPOSIT payment, "Refund to tenant", else "Payment received". */
const entryTitle = (e: LedgerEntry) =>
  e.kind === "CHARGE" ? e.description : e.kind === "REFUND" ? "Refund to tenant" : e.method === "DEPOSIT" ? "Deposit applied" : "Payment received";

/** Amount cell: muted with strikethrough when voided; a refund (money paid back) reads "−$900.00". */
function Amount({ entry, className }: { entry: LedgerEntry; className?: string }) {
  return (
    <Num className={cn(entry.voided ? "text-text-muted line-through" : className)}>
      {entry.kind === "REFUND" ? `−${formatCurrency(entry.amount)}` : formatCurrency(entry.amount)}
    </Num>
  );
}

/** A payment's or refund's paperclip shows when it has files, or when the user can add one. Never on a charge. */
const showsFiles = (e: LedgerEntry, rights: { canPay: boolean; canManagePayments: boolean }) =>
  e.kind !== "CHARGE" && ((e.kind === "PAYMENT" ? rights.canPay : rights.canManagePayments) || (e.documentCount ?? 0) > 0);

/** The paperclip of a payment, with how many files it has (muted without any); opens them. */
function FilesButton({ entry, onOpen }: { entry: LedgerEntry; onOpen: () => void }) {
  const count = entry.documentCount ?? 0;
  const label = count === 0 ? `Add a file to ${entry.number}` : `${plural(count, "file")} of ${entry.number}`;
  return (
    <Button
      size="sm"
      variant="ghost"
      iconOnly={count === 0}
      icon={count > 0 ? <Paperclip size={16} strokeWidth={1.5} /> : undefined}
      aria-label={label}
      title={label}
      onClick={onOpen}
      className={cn("max-md:h-11 max-md:min-w-11", count === 0 ? "text-text-muted" : "px-2 tabular")}
    >
      {count > 0 ? count : <Paperclip size={16} strokeWidth={1.5} />}
    </Button>
  );
}

/** The toggle's choices: By month (cards) is the default. */
const VIEW_SEGMENTS: Segment<LedgerViewMode>[] = [
  { value: "months", label: "By month" },
  { value: "entries", label: "All entries" },
];

type Reentry = { from: string } & ({ kind: "PAYMENT"; values: PaymentPrefill } | { kind: "CHARGE"; values: ChargePrefill });

export interface LedgerViewProps {
  lease: Lease;
  /** Void (OWNER). */
  canVoid: boolean;
  /** Re-enter a voided charge (charge.create). */
  canCharge: boolean;
  /** Re-enter a voided payment, add and delete payment files (payment.create). */
  canPay: boolean;
  /** Edit, refund and delete payments; edit and delete refunds and their files (payment.manage, OWNER only). */
  canManagePayments: boolean;
  /** "From deposit settlement" on a DEPOSIT payment: opens the Deposit card. */
  onOpenDeposit?: () => void;
}

/** "From deposit settlement": the link from a DEPOSIT payment to the lease's Deposit card. */
export function DepositSettlementLink({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className={cn(textLink, "pointer-events-auto relative self-start text-caption")}>
      From deposit settlement
    </button>
  );
}

/**
 * The lease page's Ledger tab: "By month" (`LedgerMonths`, the default) or "All entries" (the table, newest first; cards on
 * phones, not tappable, only the kebab acts), switched by a toggle kept in ?ledger= (`useLedgerParams`). A payment number on
 * a card opens All entries at that payment (highlighted).
 * A payment's paperclip opens its files (`PaymentFilesDrawer`), voided payments too.
 * Kebab (`entryActions`): charges Void / Adjust amount (`AdjustChargeModal`), or Re-enter when voided (none on a refund deduction); payments Edit,
 * Refund, Void and Delete (Delete and Void disabled while it has refunds), voided ones Re-enter and Delete; refunds (their own
 * rows, "−$X") Edit and Delete. Re-enter opens Add charge / Record payment prefilled, so the user checks before saving.
 * A DEPOSIT payment reads "Deposit applied" with a "From deposit settlement" link, has no actions and says why (`DEPOSIT_NOTE`).
 */
export function LedgerView({ lease, canVoid, canCharge, canPay, canManagePayments, onOpenDeposit }: LedgerViewProps) {
  const ledger = useLedger(lease.id);
  const [voiding, setVoiding] = useState<LedgerEntry | null>(null);
  const [reentry, setReentry] = useState<Reentry | null>(null);
  const [editing, setEditing] = useState<LedgerEntry | null>(null);
  const [adjusting, setAdjusting] = useState<LedgerEntry | null>(null);
  const [deletingPayment, setDeletingPayment] = useState<LedgerEntry | null>(null);
  const [deletingRefund, setDeletingRefund] = useState<LedgerEntry | null>(null);
  /** Refund a payment, or edit one of its refunds. */
  const [refunding, setRefunding] = useState<{ payment: LedgerEntry; refund?: LedgerEntry } | null>(null);
  /** `${kind}-${id}` of the payment or refund whose files are open. */
  const [filesKey, setFilesKey] = useState<string | null>(null);
  const { view, setView, showPayment, showCard, focusPayment, focusCard } = useLedgerParams();
  const cards = useMemo(() => ledger.data?.cards ?? [], [ledger.data]);
  /** A payment's "Paid: …" line (each charge links to its card), or nothing for a charge or without the allocation. */
  const paidLine = (e: LedgerEntry) => {
    const allocation = e.kind === "PAYMENT" ? allocationOf(ledger.data, e.id) : undefined;
    return allocation ? <PaidLine allocation={allocation} cards={cards} onShowCard={showCard} /> : null;
  };

  // The API sends oldest first; the design shows newest first.
  const rows = useMemo(() => (ledger.data ? [...ledger.data.entries].reverse() : []), [ledger.data]);
  const rights: LedgerRights = useMemo(() => ({ canVoid, canCharge, canPay, canManagePayments }), [canVoid, canCharge, canPay, canManagePayments]);
  const showActions = canVoid || canCharge || canPay || canManagePayments;
  const isMobile = useIsMobile();
  const showFiles = rows.some((e) => showsFiles(e, rights));
  // From the rows, so a refetch (a void, another file) shows in the open drawer.
  const filesOf = rows.find((e) => e.kind !== "CHARGE" && `${e.kind}-${e.id}` === filesKey);
  const paymentNumberOf = (paymentId: string | null) => ledger.data?.paymentAllocations.find((a) => a.paymentId === paymentId)?.paymentNumber;

  /** The row's ⋮ menu from `entryActions` (disabled items carry their hint), or null when the role has none. */
  const entries = ledger.data?.entries;
  const kebab = useMemo(
    () => (e: LedgerEntry) => {
      const paymentOf = (r: LedgerEntry) => entries?.find((x) => x.kind === "PAYMENT" && x.id === r.paymentId);
      const noun = e.kind === "CHARGE" ? "charge" : e.kind === "REFUND" ? "refund" : "payment";
      const prefill = e.voided ? prefillFromEntry(e) : null;
      const item = (action: EntryAction): Omit<MenuItem, "disabled" | "hint"> | null => {
        switch (action) {
          case "edit": {
            if (e.kind === "PAYMENT") return { label: "Edit payment", icon: <Pencil strokeWidth={1.5} />, onSelect: () => setEditing(e) };
            const payment = e.kind === "REFUND" ? paymentOf(e) : undefined;
            return payment ? { label: "Edit refund", icon: <Pencil strokeWidth={1.5} />, onSelect: () => setRefunding({ payment, refund: e }) } : null;
          }
          case "refund":
            return { label: "Refund payment", icon: <Undo2 strokeWidth={1.5} />, onSelect: () => setRefunding({ payment: e }) };
          case "void":
            return { label: `Void ${noun}`, icon: <Ban strokeWidth={1.5} />, destructive: true, onSelect: () => setVoiding(e) };
          case "delete":
            return { label: `Delete ${noun}`, icon: <Trash2 strokeWidth={1.5} />, destructive: true, onSelect: () => (e.kind === "REFUND" ? setDeletingRefund(e) : setDeletingPayment(e)) };
          case "adjust":
            return { label: "Adjust amount", icon: <SlidersHorizontal strokeWidth={1.5} />, onSelect: () => setAdjusting(e) };
          case "reenter":
            return prefill ? { label: `Re-enter ${noun}`, icon: <RotateCcw strokeWidth={1.5} />, onSelect: () => setReentry({ from: e.number, ...prefill }) } : null;
          default:
            return null;
        }
      };
      const items: MenuItem[] = [];
      for (const a of entryActions(e, rights, !e.voided || prefillFromEntry(e) !== null)) {
        const it = item(a.action);
        if (it) items.push({ ...it, disabled: !!a.hint, hint: a.hint });
      }
      return items.length > 0 ? <KebabMenu label={`Actions for ${e.number}`} items={items} /> : null;
    },
    [rights, entries],
  );
  /** Under a payment: "Refunded $X"; under a DEPOSIT payment, why it has no actions (only for a role that would have some). */
  const paymentNotes = (e: LedgerEntry) => {
    const refunded = e.kind === "PAYMENT" ? refundedNote(e) : null;
    return (
      <>
        {refunded && <Caption>{refunded}</Caption>}
        {isDepositPayment(e) && showActions && <Caption className="text-text-muted">{DEPOSIT_NOTE}</Caption>}
      </>
    );
  };

  const columns = ((): Column<LedgerEntry>[] => {
    const cols: Column<LedgerEntry>[] = [
      { key: "date", header: "Date", cell: (e) => <span className={cn(e.voided && "text-text-muted")}>{formatDate(e.date)}</span> },
      {
        key: "description",
        header: "Description",
        className: "w-full whitespace-normal py-2",
        cell: (e) => (
          <div
            id={e.kind === "PAYMENT" ? entryAnchor(e.id) : undefined}
            className={cn("flex min-w-40 scroll-mt-24 flex-col rounded-control", e.voided && "text-text-muted", e.id === focusPayment && "bg-info-soft px-2 ring-2 ring-info")}
          >
            <span className="flex flex-wrap items-center gap-2">
              {entryTitle(e)}
              {e.voided && <Badge tone="neutral">Voided</Badge>}
            </span>
            <Caption>{e.kind === "REFUND" ? `${e.number} · for ${paymentNumberOf(e.paymentId) ?? "a payment"}` : e.number}</Caption>
            {paidLine(e)}
            {paymentNotes(e)}
            {isDepositPayment(e) && onOpenDeposit && <DepositSettlementLink onOpen={onOpenDeposit} />}
            {e.voided && e.voidReason && <Caption>Reason: {e.voidReason}</Caption>}
          </div>
        ),
      },
      { key: "method", header: "Method", cell: (e) => (e.method ? <span className={cn(e.voided && "text-text-muted")}>{paymentMethodLabel(e.method)}</span> : <Dash />) },
      { key: "charge", header: "Charge", align: "right", cell: (e) => (e.kind === "CHARGE" ? <Amount entry={e} /> : <Dash />) },
      {
        key: "payment",
        header: "Payment",
        align: "right",
        cell: (e) => (e.kind === "PAYMENT" ? <Amount entry={e} className="text-success" /> : e.kind === "REFUND" ? <Amount entry={e} /> : <Dash />),
      },
      { key: "balance", header: "Balance", align: "right", cell: (e) => <BalanceText value={e.runningBalance} className={cn(e.voided && "text-text-muted")} /> },
    ];
    if (showFiles) {
      cols.push({ key: "files", header: <span className="sr-only">Files</span>, width: 64, cell: (e) => showsFiles(e, rights) && <FilesButton entry={e} onOpen={() => setFilesKey(`${e.kind}-${e.id}`)} /> });
    }
    if (showActions) cols.push({ key: "actions", header: <span className="sr-only">Actions</span>, width: 48, cell: kebab });
    return cols;
  })();

  const state = ledger.isError ? "error" : ledger.isPending ? "loading" : rows.length === 0 ? "empty" : "ideal";
  /** A card's kebab: the same actions as its charge row. */
  const entryOf = (kind: LedgerEntry["kind"], id: string) => ledger.data?.entries.find((e) => e.kind === kind && e.id === id);
  const actionsFor = (chargeId: string) => {
    const entry = entryOf("CHARGE", chargeId);
    return entry ? kebab(entry) : null;
  };
  /** By month: a payment's and a refund's ⋮ and a payment's note, the same as their rows in All entries. */
  const paymentMenu = (paymentId: string) => {
    const entry = entryOf("PAYMENT", paymentId);
    return entry ? kebab(entry) : null;
  };
  const refundMenu = (refundId: string) => {
    const entry = entryOf("REFUND", refundId);
    return entry ? kebab(entry) : null;
  };
  const paymentNote = (paymentId: string) => {
    const entry = entryOf("PAYMENT", paymentId);
    if (!entry) return null;
    return isDepositPayment(entry) ? (showActions ? DEPOSIT_NOTE : null) : refundedNote(entry);
  };

  // All entries: scroll to the payment asked for (?payment=) once the rows are there.
  useEffect(() => {
    if (view === "entries" && state === "ideal" && focusPayment) document.getElementById(entryAnchor(focusPayment))?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [view, state, focusPayment]);
  const balance = ledger.data?.summary.balance;
  const empty = { title: "No charges or payments yet", description: "Rent is billed automatically before each due date. You can also add a charge." };
  const error = { title: "Couldn't load the ledger", description: ledger.isError ? errorText(ledger.error) : undefined, onRetry: () => void ledger.refetch() };

  return (
    <>
      <SegmentedControl<LedgerViewMode> aria-label="Ledger view" value={view} onChange={setView} segments={VIEW_SEGMENTS} className="self-start" />
      {view === "months" ? (
        <LedgerMonths
          ledger={ledger.data}
          state={state}
          empty={empty}
          error={error}
          actionsFor={actionsFor}
          onShowPayment={showPayment}
          focusCard={focusCard}
          onOpenDeposit={onOpenDeposit}
          paymentMenu={paymentMenu}
          paymentNote={paymentNote}
          refundMenu={refundMenu}
        />
      ) : isMobile ? (
        <CardList
          rows={rows}
          rowKey={(e) => `${e.kind}-${e.id}`}
          state={state}
          caption="Ledger"
          empty={empty}
          error={error}
          renderCard={(e) => (
            <div id={e.kind === "PAYMENT" ? entryAnchor(e.id) : undefined} className={cn("scroll-mt-24 rounded-card", e.id === focusPayment && "ring-2 ring-info")}>
            <ListCard
              muted={e.voided}
              title={entryTitle(e)}
              subtitle={[e.number, formatDate(e.date), e.method ? paymentMethodLabel(e.method) : null].filter(Boolean).join(" · ")}
              badge={
                <>
                  {e.kind === "CHARGE" ? <Badge tone="neutral">Charge</Badge> : e.kind === "REFUND" ? <Badge tone="warning">Refund</Badge> : <Badge tone="success">Payment</Badge>}
                  {e.voided && <Badge tone="neutral">Voided</Badge>}
                </>
              }
              amount={{ value: <Amount entry={e} className={e.kind === "PAYMENT" ? "text-success" : undefined} /> }}
              facts={[
                { label: "Balance after", value: <BalanceText value={e.runningBalance} className={cn(e.voided && "text-text-muted")} /> },
                // Not next to the kebab: it would push the date out of the card's second line.
                ...(showsFiles(e, rights)
                  ? [
                      {
                        label: "Files",
                        value: (
                          <span className="pointer-events-auto relative -mx-2 inline-flex">
                            <FilesButton entry={e} onOpen={() => setFilesKey(`${e.kind}-${e.id}`)} />
                          </span>
                        ),
                      },
                    ]
                  : []),
              ]}
              note={
                paidLine(e) || (e.voided && e.voidReason) || isDepositPayment(e) || e.kind === "REFUND" || refundedNote(e) ? (
                  <>
                    {e.kind === "REFUND" && <span className="block">For {paymentNumberOf(e.paymentId) ?? "a payment"}</span>}
                    {paidLine(e)}
                    {paymentNotes(e)}
                    {e.voided && e.voidReason ? `Reason: ${e.voidReason}` : null}
                    {isDepositPayment(e) && onOpenDeposit && <DepositSettlementLink onOpen={onOpenDeposit} />}
                  </>
                ) : undefined
              }
              actions={showActions ? kebab(e) : undefined}
            />
            </div>
          )}
        />
      ) : (
        <DataTable columns={columns} rows={rows} rowKey={(e) => `${e.kind}-${e.id}`} state={state} density="compact" caption="Ledger" empty={empty} error={error} />
      )}

      {filesOf && (
        <PaymentFilesDrawer
          leaseId={lease.id}
          entry={filesOf}
          allocation={filesOf.kind === "PAYMENT" ? allocationOf(ledger.data, filesOf.id) : undefined}
          cards={cards}
          paymentNumber={paymentNumberOf(filesOf.paymentId)}
          onClose={() => setFilesKey(null)}
        />
      )}
      {editing && balance !== undefined && (
        <RecordPaymentModal
          targets={[leasePaymentTarget(lease, balance)]}
          presetLeaseId={lease.id}
          edit={{ payment: editing, refunds: allocationOf(ledger.data, editing.id)?.refunds ?? [] }}
          onClose={() => setEditing(null)}
        />
      )}
      {refunding && ledger.data && (
        <RefundModal
          leaseId={lease.id}
          payment={refunding.payment}
          refund={refunding.refund}
          summary={ledger.data.summary}
          entries={ledger.data.entries}
          onClose={() => setRefunding(null)}
        />
      )}
      <DeletePaymentDialog leaseId={lease.id} payment={deletingPayment} onClose={() => setDeletingPayment(null)} />
      <DeleteRefundDialog leaseId={lease.id} refund={deletingRefund} onClose={() => setDeletingRefund(null)} />
      {adjusting && <AdjustChargeModal leaseId={lease.id} charge={adjusting} onClose={() => setAdjusting(null)} />}
      {voiding && <VoidEntryModal leaseId={lease.id} entry={voiding} onClose={() => setVoiding(null)} />}
      {reentry?.kind === "CHARGE" && (
        <AddChargeModal leaseId={lease.id} month={currentMonthUTC()} reentry={{ from: reentry.from, values: reentry.values }} onClose={() => setReentry(null)} />
      )}
      {reentry?.kind === "PAYMENT" && balance !== undefined && (
        <RecordPaymentModal
          targets={[leasePaymentTarget(lease, balance)]}
          presetLeaseId={lease.id}
          reentry={{ from: reentry.from, values: reentry.values }}
          // The ledger is right here, under the modal.
          onOpenLedger={() => {}}
          onClose={() => setReentry(null)}
        />
      )}
    </>
  );
}
