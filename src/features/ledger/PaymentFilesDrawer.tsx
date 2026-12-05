import { Badge } from "@/components/atoms";
import { Drawer } from "@/components/organisms";
import { formatCurrency, formatDate } from "@/lib/format";
import { paymentMethodLabel } from "@/lib/labels";
import { DocumentsPanel } from "@/features/documents/DocumentsPanel";
import { allocationText } from "@/features/ledger/cards";
import type { LedgerCard, LedgerEntry, LedgerPaymentAllocation } from "@/types/ledger";

/**
 * One payment's files (receipts, check photos, transfer confirmations), or one refund's proof: the Documents panel in an lg
 * drawer. A payment's need payment.create to add and delete; a refund's are OWNER only (`canManageDocuments`). Works on a
 * voided payment too. Mount it only while open.
 */
export function PaymentFilesDrawer({
  leaseId,
  entry,
  allocation,
  cards = [],
  paymentNumber,
  onClose,
}: {
  leaseId: string;
  /** A PAYMENT or REFUND ledger entry. */
  entry: LedgerEntry;
  /** What the payment paid: shown under the header line ("Paid: Oct rent $600.00 …"). */
  allocation?: LedgerPaymentAllocation;
  cards?: LedgerCard[];
  /** A refund's payment ("for PMT-…" in the header). */
  paymentNumber?: string;
  onClose: () => void;
}) {
  const refund = entry.kind === "REFUND";
  const line = [entry.number, formatCurrency(entry.amount), entry.method ? paymentMethodLabel(entry.method) : null, formatDate(entry.date), refund && paymentNumber ? `for ${paymentNumber}` : null]
    .filter(Boolean)
    .join(" · ");
  return (
    <Drawer
      open
      onOpenChange={(open) => !open && onClose()}
      size="lg"
      title={refund ? "Refund proof" : "Files"}
      description={
        allocation && !refund ? (
          <>
            <span className="block">{line}</span>
            <span className="block break-words">{allocationText(allocation, cards)}</span>
          </>
        ) : (
          line
        )
      }
      status={entry.voided ? <Badge tone="neutral">Voided</Badge> : undefined}
    >
      {refund && entry.paymentId ? (
        <DocumentsPanel target={{ owner: "refunds", ownerId: entry.id, leaseId, paymentId: entry.paymentId }} emptyText="No proof on this refund yet." />
      ) : (
        <DocumentsPanel target={{ owner: "payments", ownerId: entry.id, leaseId }} emptyText="No files on this payment yet." />
      )}
    </Drawer>
  );
}
