import { useId, useState } from "react";
import { AlertTriangle, Plus, X } from "lucide-react";
import { Button, CurrencyInput, Input, Num, Select, Skeleton, Small, Textarea } from "@/components/atoms";
import { FormField, InlineError, toast } from "@/components/molecules";
import { Modal } from "@/components/organisms";
import { ApiError, errorText } from "@/lib/api";
import { centsToAmount, formatCurrency, formatDate } from "@/lib/format";
import { labelOptions, paymentMethodLabels, referenceHint } from "@/lib/labels";
import { categoryOptions } from "@/features/documents/categories";
import { useDocumentCategories } from "@/features/documents/hooks";
import { balanceToneClass } from "@/features/leases/stats";
import { useCreateRefund, useEditRefund, useRefunds } from "@/features/ledger/hooks";
import { receiptCategory, receiptErrorField, type ReceiptValue } from "@/features/ledger/paymentForm";
import { ReceiptField, type ReceiptErrors } from "@/features/ledger/ReceiptField";
import {
  MAX_DEDUCTIONS,
  MAX_DESCRIPTION,
  MAX_NOTES,
  MAX_REFERENCE,
  changeRefund,
  creditAfterLine,
  hasRefundErrors,
  leftToRefundCents,
  newRefundDeduction,
  owesAfterRefund,
  refundBody,
  refundDefaults,
  refundErrors,
  refundLine,
  refundMessageTarget,
  type RefundContext,
  type RefundErrors,
  type RefundValues,
} from "@/features/ledger/refundForm";
import { BALANCE_OWED_AFTER_REFUND, type LedgerEntry, type Refund, type SelectablePaymentMethod } from "@/types/ledger";

/** The yellow note, live and in the warning toast after saving. */
const OWES_NOTE = "After this refund the tenant owes money.";

export interface RefundModalProps {
  leaseId: string;
  /** The PAYMENT ledger entry being refunded. */
  payment: LedgerEntry;
  /** Edit: the REFUND ledger entry (its deductions, reference and notes come from GET .../refunds). Omit to create one. */
  refund?: LedgerEntry;
  /** The ledger's summary now: credit and balance. */
  summary: { credit: string; balance: string };
  /** The ledger's entries (which charges are due when, for the colour of "after this refund"). */
  entries: LedgerEntry[];
  onClose: () => void;
}

/**
 * "Refund payment" / "Edit refund" (OWNER only). Edit loads the refund first (the ledger has no deductions). Mount it only while open.
 */
export function RefundModal(props: RefundModalProps) {
  const { leaseId, payment, refund, onClose } = props;
  const list = useRefunds(leaseId, payment.id, { enabled: !!refund });
  const saved = refund ? list.data?.find((r) => r.id === refund.id) : undefined;
  const title = refund ? `Edit refund ${refund.number}` : `Refund payment ${payment.number}`;

  if (refund && !saved) {
    return (
      <Modal
        open
        size="lg"
        onOpenChange={(open) => !open && onClose()}
        title={title}
        footer={<Button onClick={onClose}>Cancel</Button>}
      >
        {list.isError ? (
          <InlineError title="Couldn't load the refund" description={errorText(list.error)} onRetry={() => void list.refetch()} />
        ) : list.isPending ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-10" />
            <Skeleton className="h-10" />
            <Skeleton className="h-24" />
          </div>
        ) : (
          <InlineError title={`Refund ${refund.number} isn't on this payment any more.`} />
        )}
      </Modal>
    );
  }
  return <RefundForm {...props} title={title} saved={saved} />;
}

/**
 * The refund fields: Amount (follows credit − deductions, capped at what is left to refund, until typed in; over the cap is an
 * error at once), Refund date (today; not before the payment), Method (no DEPOSIT), Reference, Notes, Deductions (description
 * + amount, up to 20) and, when creating, the proof file with its type (multipart). Live lines: "Refund to tenant: $X · Kept:
 * $Y", "Credit now $C · after this refund $Z" (coloured like the lease balance) and the yellow note when the tenant will owe
 * money. After saving, `BALANCE_OWED_AFTER_REFUND` gives a warning toast. Backend errors go under their field or row; 409s show
 * at the top as they are.
 */
function RefundForm({ leaseId, payment, summary, entries, onClose, title, saved }: RefundModalProps & { title: string; saved?: Refund }) {
  const id = useId();
  const create = useCreateRefund();
  const editRefund = useEditRefund();
  const categories = useDocumentCategories();
  const [ctx] = useState<RefundContext>(() => ({
    credit: summary.credit,
    balance: summary.balance,
    paymentAmount: payment.amount,
    refundedAmount: payment.refundedAmount ?? "0.00",
    paymentDate: payment.date,
    editing: saved ? { amount: saved.amount, deductionsTotal: saved.deductionsTotal } : undefined,
  }));
  const [values, setValues] = useState<RefundValues>(() => refundDefaults(ctx, payment, saved));
  const [dirty, setDirty] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<RefundErrors>({});
  const [formError, setFormError] = useState("");
  const [proof, setProof] = useState<ReceiptValue>({ file: null, category: null });
  const [proofErrors, setProofErrors] = useState<ReceiptErrors>({});
  const busy = create.isPending || editRefund.isPending;

  const local = refundErrors(values, ctx);
  // Going over what is left to refund shows at once; the other checks after the first Save.
  const overCap = local.amount?.startsWith("Only ") ? local.amount : undefined;
  const shown: RefundErrors = submitted ? { ...local, ...serverErrors } : { ...(overCap ? { amount: overCap } : {}), ...serverErrors };
  const left = formatCurrency(centsToAmount(leftToRefundCents(ctx)));
  const credit = creditAfterLine(values, ctx, entries);
  const owes = owesAfterRefund(values, ctx);

  const set = <K extends keyof RefundValues>(key: K, value: RefundValues[K]) => {
    setValues((v) => changeRefund(v, key, value, ctx));
    setServerErrors({});
    setDirty(true);
  };
  const setRow = (key: string, part: Partial<{ description: string; amount: number | "" }>) =>
    set(
      "deductions",
      values.deductions.map((d) => (d.key === key ? { ...d, ...part } : d)),
    );

  const confirmClose = () => !busy && ((!dirty && !proof.file) || window.confirm("Discard changes?"));

  const submit = async () => {
    setSubmitted(true);
    setFormError("");
    setServerErrors({});
    setProofErrors({});
    if (hasRefundErrors(refundErrors(values, ctx))) return;
    try {
      const result = saved
        ? await editRefund.mutateAsync({ leaseId, paymentId: payment.id, refundId: saved.id, body: refundBody(values, true) })
        : await create.mutateAsync({
            leaseId,
            paymentId: payment.id,
            body: refundBody(values),
            file: proof.file,
            category: receiptCategory(proof, categoryOptions(categories.data, "refunds")),
          });
      const done = saved ? `Refund ${result.refundNumber} updated` : `Refund ${result.refundNumber} of ${formatCurrency(result.amount)} recorded`;
      toast.success(result.document ? `${done} with proof` : done);
      if (result.warnings.includes(BALANCE_OWED_AFTER_REFUND)) toast.warning(OWES_NOTE, { description: `Refund ${result.refundNumber}` });
      onClose();
    } catch (err) {
      if (!(err instanceof ApiError) || err.messages.length === 0) return setFormError(errorText(err));
      const next: RefundErrors = {};
      const onProof: ReceiptErrors = {};
      const general: string[] = [];
      for (const m of err.messages) {
        const proofField = proof.file ? receiptErrorField(m, err.status) : null;
        if (proofField === "file") onProof.file = [onProof.file, m].filter(Boolean).join(" ");
        else if (proofField) onProof.category = m;
        else {
          const target = refundMessageTarget(m);
          if (!target) general.push(m);
          else if ("row" in target) {
            const key = values.deductions[target.row]?.key;
            if (!key) general.push(m);
            else next.rows = { ...next.rows, [key]: { ...next.rows?.[key], [target.part]: m } };
          } else next[target.field] = [next[target.field], m].filter(Boolean).join(" ");
        }
      }
      setServerErrors(next);
      setProofErrors(onProof);
      setFormError(general.join(" "));
    }
  };

  const hint = referenceHint(values.method);

  return (
    <Modal
      open
      size="lg"
      onOpenChange={(open) => !open && onClose()}
      confirmClose={confirmClose}
      title={title}
      description={`Payment ${payment.number} · ${formatCurrency(payment.amount)} · ${formatDate(payment.date)}`}
      footer={
        <>
          <Button disabled={busy} onClick={() => confirmClose() && onClose()}>
            Cancel
          </Button>
          <Button variant="primary" disabled={busy} aria-busy={busy || undefined} onClick={() => void submit()}>
            {busy ? "Saving..." : saved ? "Save changes" : "Refund payment"}
          </Button>
        </>
      }
    >
      <form
        id={`${id}-form`}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="flex flex-col gap-4"
      >
        {formError && <InlineError title={formError} />}
        <fieldset disabled={busy} className="contents">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <FormField label="Amount" htmlFor={`${id}-amount`} required error={shown.amount} help={`Left to refund on this payment: ${left}`}>
              <CurrencyInput id={`${id}-amount`} value={values.amount} onChange={(x) => set("amount", x)} />
            </FormField>
            <FormField label="Refund date" htmlFor={`${id}-date`} required error={shown.refundedOn}>
              <Input id={`${id}-date`} type="date" min={payment.date} value={values.refundedOn} onChange={(e) => set("refundedOn", e.target.value)} />
            </FormField>
          </div>
          <FormField label="Method" htmlFor={`${id}-method`} required error={shown.method}>
            <Select id={`${id}-method`} value={values.method} onChange={(e) => set("method", e.target.value as SelectablePaymentMethod)}>
              {labelOptions(paymentMethodLabels).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Reference" htmlFor={`${id}-reference`} error={shown.reference} help={hint}>
            <Input
              id={`${id}-reference`}
              maxLength={MAX_REFERENCE}
              autoComplete="off"
              placeholder={hint ? undefined : "Check number or confirmation ID"}
              value={values.reference}
              onChange={(e) => set("reference", e.target.value)}
            />
          </FormField>
          <FormField label="Notes" htmlFor={`${id}-notes`} error={shown.notes}>
            <Textarea id={`${id}-notes`} maxLength={MAX_NOTES} value={values.notes} onChange={(e) => set("notes", e.target.value)} />
          </FormField>

          <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 p-0">
            <legend className="mb-2 p-0 text-small font-semibold text-text-primary">Deductions</legend>
            {values.deductions.length === 0 && <Small>No deductions: nothing is kept back. Each deduction is billed to the tenant as a charge.</Small>}
            {values.deductions.map((d, i) => {
              const rowErrors = shown.rows?.[d.key];
              return (
                <div key={d.key} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 gap-y-2 md:grid-cols-[minmax(0,1fr)_10rem_auto] md:items-start">
                  <FormField label={`Description ${i + 1}`} htmlFor={`${id}-d-${d.key}`} error={rowErrors?.description} className="col-span-2 md:col-span-1">
                    <Input
                      id={`${id}-d-${d.key}`}
                      value={d.description}
                      maxLength={MAX_DESCRIPTION}
                      placeholder="e.g. Cleaning"
                      onChange={(e) => setRow(d.key, { description: e.target.value })}
                    />
                  </FormField>
                  <FormField label="Amount" htmlFor={`${id}-a-${d.key}`} error={rowErrors?.amount}>
                    <CurrencyInput id={`${id}-a-${d.key}`} value={d.amount} onChange={(amount) => setRow(d.key, { amount })} />
                  </FormField>
                  <Button
                    variant="ghost"
                    iconOnly
                    icon={<X size={16} strokeWidth={1.5} />}
                    aria-label={`Remove deduction ${i + 1}`}
                    onClick={() =>
                      set(
                        "deductions",
                        values.deductions.filter((x) => x.key !== d.key),
                      )
                    }
                    className="mt-6 max-md:h-11 max-md:w-11"
                  />
                </div>
              );
            })}
            {shown.deductions && <Small className="text-danger">{shown.deductions}</Small>}
            {values.deductions.length < MAX_DEDUCTIONS && (
              <Button
                size="sm"
                variant="ghost"
                icon={<Plus size={14} strokeWidth={1.5} />}
                onClick={() => set("deductions", [...values.deductions, newRefundDeduction()])}
                className="self-start max-md:h-11"
              >
                Add deduction
              </Button>
            )}
          </fieldset>

          <div className="flex flex-col gap-1 rounded-control border border-border-subtle bg-surface-2 p-3" aria-live="polite">
            <Num className="text-small font-semibold text-text-primary">{refundLine(values)}</Num>
            <Small className="tabular text-text-muted">
              Credit now {credit.now} · after this refund <span className={balanceToneClass[credit.tone]}>{credit.after}</span>
            </Small>
          </div>
          {owes && (
            <div role="status" className="flex items-start gap-2 rounded-control border border-warning/30 bg-warning-soft p-3 text-small text-text-primary">
              <AlertTriangle size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-warning" aria-hidden />
              <span>{OWES_NOTE}</span>
            </div>
          )}

          {!saved && <ReceiptField label="Attach proof" value={proof} onChange={setProof} errors={proofErrors} onErrors={setProofErrors} disabled={busy} />}
        </fieldset>
      </form>
    </Modal>
  );
}
