import { toast } from "@/components/molecules";
import { ConfirmDialog } from "@/components/organisms";
import { errorText } from "@/lib/api";
import { useDeletePayment, useDeleteRefund } from "@/features/ledger/hooks";
import type { LedgerEntry } from "@/types/ledger";

/**
 * "Delete payment PMT-…?" (OWNER only): the payment and its documents, for good. The backend's 409 (DEPOSIT, has refunds,
 * changed while deleting) shows inside as it is. null keeps it closed.
 */
export function DeletePaymentDialog({ leaseId, payment, onClose }: { leaseId: string; payment: LedgerEntry | null; onClose: () => void }) {
  const del = useDeletePayment();
  const close = () => {
    del.reset();
    onClose();
  };
  return (
    <ConfirmDialog
      open={payment !== null}
      onOpenChange={(open) => !open && close()}
      title={`Delete payment ${payment?.number ?? ""}?`}
      consequence="This deletes the payment and its documents."
      confirmLabel="Delete payment"
      destructive
      onConfirm={() => {
        if (!payment) return;
        del.mutate({ leaseId, paymentId: payment.id }, {
          onSuccess: (deleted) => {
            toast.success(`Payment ${deleted.paymentNumber} deleted`);
            close();
          },
        });
      }}
      busy={del.isPending}
      error={del.isError ? errorText(del.error) : null}
    />
  );
}

/**
 * "Delete refund RFD-…?" (OWNER only): the refund and its documents; its deduction charges are voided. 409s show inside as
 * they are. null keeps it closed.
 */
export function DeleteRefundDialog({ leaseId, refund, onClose }: { leaseId: string; refund: LedgerEntry | null; onClose: () => void }) {
  const del = useDeleteRefund();
  const close = () => {
    del.reset();
    onClose();
  };
  return (
    <ConfirmDialog
      open={refund !== null}
      onOpenChange={(open) => !open && close()}
      title={`Delete refund ${refund?.number ?? ""}?`}
      consequence="This deletes the refund and its documents, and voids its deduction charges."
      confirmLabel="Delete refund"
      destructive
      onConfirm={() => {
        if (!refund?.paymentId) return;
        del.mutate({ leaseId, paymentId: refund.paymentId, refundId: refund.id }, {
          onSuccess: (deleted) => {
            toast.success(`Refund ${deleted.refundNumber} deleted`);
            close();
          },
        });
      }}
      busy={del.isPending}
      error={del.isError ? errorText(del.error) : null}
    />
  );
}
