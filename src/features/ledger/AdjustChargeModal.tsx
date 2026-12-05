import { useState } from "react";
import { Body, Button, CurrencyInput, Textarea } from "@/components/atoms";
import { FormField, InlineError, toast } from "@/components/molecules";
import { Modal } from "@/components/organisms";
import { ApiError, errorText } from "@/lib/api";
import { centsToAmount, formatCurrency, formatDate, toCents } from "@/lib/format";
import { adjustErrors, MAX_ADJUST_REASON } from "@/features/ledger/adjust";
import { useAdjustCharge } from "@/features/ledger/hooks";
import type { LedgerEntry } from "@/types/ledger";

/**
 * "Adjust amount" of a live charge (OWNER, or a manager with money.void): the current amount, the new amount and a required
 * reason, in one call (the charge is voided and a replacement with a new number created). Toast "Charge adjusted". Errors
 * (409 voided, same amount, refund deduction) show inside as they are. Mount it only while open.
 */
export function AdjustChargeModal({ leaseId, charge, onClose }: { leaseId: string; charge: LedgerEntry; onClose: () => void }) {
  const adjust = useAdjustCharge();
  const [amount, setAmount] = useState<number | "">("");
  const [reason, setReason] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ amount?: string; reason?: string }>({});
  const [error, setError] = useState<string | null>(null);
  const busy = adjust.isPending;

  const confirm = async () => {
    setError(null);
    const errors = adjustErrors(charge.amount, amount, reason);
    setFieldErrors(errors);
    if (errors.amount || errors.reason) return;
    try {
      const { voided, replacement } = await adjust.mutateAsync({ leaseId, chargeId: charge.id, body: { amount: centsToAmount(toCents(amount as number)), reason: reason.trim() } });
      toast.success("Charge adjusted", { description: `${voided.invoiceNumber} ${formatCurrency(voided.amount)} → ${replacement.invoiceNumber} ${formatCurrency(replacement.amount)}` });
      onClose();
    } catch (err) {
      const messages = err instanceof ApiError ? err.messages : [];
      const onAmount = messages.filter((m) => m.startsWith("amount "));
      const onReason = messages.filter((m) => m.startsWith("reason "));
      setFieldErrors({ amount: onAmount.join(" ") || undefined, reason: onReason.join(" ") || undefined });
      const rest = messages.filter((m) => !onAmount.includes(m) && !onReason.includes(m));
      if (rest.length > 0 || messages.length === 0) setError(rest.length > 0 ? rest.join(" ") : errorText(err));
    }
  };

  return (
    <Modal
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      title={`Adjust charge ${charge.number}`}
      description={`${charge.description ?? ""} · Due ${formatDate(charge.date)}`}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy} aria-busy={busy || undefined} onClick={() => void confirm()}>
            {busy ? "Adjusting..." : "Adjust charge"}
          </Button>
        </>
      }
    >
      <Body className="m-0">
        The charge is voided and a new one with the new amount and a new number replaces it. What it had paid moves to the new one; anything extra becomes credit.
      </Body>
      {error && <InlineError title={error} />}
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void confirm();
        }}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <FormField label="Current amount" htmlFor="adjust-current">
            <CurrencyInput id="adjust-current" value={centsToAmount(toCents(charge.amount))} onChange={() => {}} disabled />
          </FormField>
          <FormField label="New amount" htmlFor="adjust-amount" required error={fieldErrors.amount}>
            <CurrencyInput id="adjust-amount" value={amount} onChange={setAmount} disabled={busy} />
          </FormField>
        </div>
        <FormField label="Reason" htmlFor="adjust-reason" required error={fieldErrors.reason} help={`${reason.trim().length} / ${MAX_ADJUST_REASON}`}>
          <Textarea id="adjust-reason" maxLength={MAX_ADJUST_REASON} value={reason} onChange={(e) => setReason(e.target.value)} disabled={busy} placeholder="e.g. Moved out Nov 15: half month" />
        </FormField>
      </form>
    </Modal>
  );
}
