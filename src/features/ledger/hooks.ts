import { queryOptions, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { ApiError, apiFetch, OFFLINE_MESSAGE } from "@/lib/api";
import { documentKeys } from "@/features/documents/keys";
import { isPaymentAnswer, isUnclearReply, paymentRequest } from "@/features/ledger/paymentForm";
import { leaseKeys, rentRollPrefix } from "@/features/leases/keys";
import { settingsKeys } from "@/features/settings/keys";
import { tenantKeys } from "@/features/tenants/keys";
import type {
  Charge,
  ChargeAdjustBody,
  ChargeAdjusted,
  ChargeCreateBody,
  LedgerResponse,
  Payment,
  PaymentCreateBody,
  PaymentEditBody,
  PaymentRecorded,
  Refund,
  RefundBody,
  RefundSaved,
  VoidBody,
} from "@/types/ledger";

const leasePath = (id: string) => `/leases/${encodeURIComponent(id)}`;

/**
 * After any charge, payment, void or billing run: the rent roll, every lease query (lists, details, ledgers:
 * balances change) and tenants (their lease cards show balances).
 */
export function refreshAfterMoneyChange(qc: QueryClient) {
  void qc.invalidateQueries({ queryKey: rentRollPrefix });
  void qc.invalidateQueries({ queryKey: leaseKeys.all });
  void qc.invalidateQueries({ queryKey: tenantKeys.all });
}

/**
 * After an audited money change (payment edit / delete, refunds, adjust): everything `refreshAfterMoneyChange` reloads (ledger
 * list and By month, lease header and balance, tenants, rent roll month and year), plus payment and refund documents (a
 * deleted payment takes its files along) and the audit log.
 */
export function refreshAfterAuditedMoneyChange(qc: QueryClient) {
  refreshAfterMoneyChange(qc);
  void qc.invalidateQueries({ queryKey: documentKeys.all, predicate: (q) => q.queryKey[1] !== documentKeys.categories[1] });
  void qc.invalidateQueries({ queryKey: settingsKeys.auditLog });
}

/** GET /leases/:id/ledger: entries oldest first, voided ones included, plus the summary. Works for any lease status. */
export function useLedger(leaseId: string, options: { enabled?: boolean } = {}) {
  return useQuery({ ...ledgerQuery(leaseId), enabled: options.enabled });
}

/** The ledger query options, also for a one-off fetch (the Rent Roll's Email reminder needs the overdue amount). */
export function ledgerQuery(leaseId: string) {
  return queryOptions({
    queryKey: leaseKeys.ledger(leaseId),
    queryFn: ({ signal }) => apiFetch<LedgerResponse>(`${leasePath(leaseId)}/ledger`, { signal }),
  });
}

/** POST /leases/:id/charges. 409 on a DRAFT lease or "Rent for {month} already exists". */
export function useAddCharge() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leaseId, body }: { leaseId: string; body: ChargeCreateBody }) =>
      apiFetch<Charge>(`${leasePath(leaseId)}/charges`, { method: "POST", body }),
    onSuccess: () => refreshAfterMoneyChange(qc),
  });
}

/**
 * POST /leases/:id/payments, with `file` as multipart (the payment and its receipt, all or nothing). Overpayment is allowed
 * (balance goes negative). 409 on a DRAFT lease. Never retried by itself. When the reply is lost or unclear
 * (`unclearPayment`), the payment may have been saved: the ledger and the rent roll reload too.
 */
export function useRecordPayment() {
  const qc = useQueryClient();
  return useMutation({
    // Offline it fails at once; the default would wait and send it by itself later.
    networkMode: "always",
    mutationFn: async ({ leaseId, body, file = null, category = "" }: { leaseId: string; body: PaymentCreateBody; file?: File | null; category?: string }) => {
      const saved = await apiFetch<PaymentRecorded>(`${leasePath(leaseId)}/payments`, { method: "POST", retry: false, ...paymentRequest(body, file, category) });
      if (!isPaymentAnswer(saved)) throw new ApiError(0, [OFFLINE_MESSAGE]);
      return saved;
    },
    onSuccess: (saved) => {
      refreshAfterMoneyChange(qc);
      if (saved.document) void qc.invalidateQueries({ queryKey: documentKeys.all, predicate: (q) => q.queryKey[1] !== documentKeys.categories[1] });
    },
    onError: (err) => {
      if (unclearPayment(err)) refreshAfterMoneyChange(qc);
    },
  });
}

/** The payment may have been saved although this error came back: no answer, a 5xx, or something that isn't an API error. */
export const unclearPayment = (err: unknown) => isUnclearReply(err instanceof ApiError ? err.status : null);

/** POST /leases/:id/charges/:chargeId/void (OWNER, or a manager with money.void). 409 "Charge {number} is already voided". */
export function useVoidCharge() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leaseId, chargeId, body }: { leaseId: string; chargeId: string; body: VoidBody }) =>
      apiFetch<Charge>(`${leasePath(leaseId)}/charges/${encodeURIComponent(chargeId)}/void`, { method: "POST", body }),
    onSuccess: () => refreshAfterMoneyChange(qc),
  });
}

/** POST /leases/:id/payments/:paymentId/void (OWNER, or a manager with money.void). 409 "Payment {number} is already voided". */
export function useVoidPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leaseId, paymentId, body }: { leaseId: string; paymentId: string; body: VoidBody }) =>
      apiFetch<Payment>(`${leasePath(leaseId)}/payments/${encodeURIComponent(paymentId)}/void`, { method: "POST", body }),
    onSuccess: () => refreshAfterMoneyChange(qc),
  });
}

const paymentPath = (leaseId: string, paymentId: string) => `${leasePath(leaseId)}/payments/${encodeURIComponent(paymentId)}`;
const refundsPath = (leaseId: string, paymentId: string) => `${paymentPath(leaseId, paymentId)}/refunds`;

/** A 409 on an audited money change means the screen is out of date (someone else changed it): reload the money views. */
function refreshOnConflict(qc: QueryClient) {
  return (err: unknown) => {
    if (err instanceof ApiError && err.status === 409) refreshAfterMoneyChange(qc);
  };
}

/** PATCH /leases/:id/payments/:paymentId (OWNER only). 409: DEPOSIT, voided, amount below what is refunded, date after a refund. */
export function useEditPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leaseId, paymentId, body }: { leaseId: string; paymentId: string; body: PaymentEditBody }) =>
      apiFetch<Payment>(paymentPath(leaseId, paymentId), { method: "PATCH", body }),
    onSuccess: () => refreshAfterAuditedMoneyChange(qc),
    onError: refreshOnConflict(qc),
  });
}

/** DELETE /leases/:id/payments/:paymentId (OWNER only), with its documents. 409: DEPOSIT, has refunds. */
export function useDeletePayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leaseId, paymentId }: { leaseId: string; paymentId: string }) => apiFetch<Payment>(paymentPath(leaseId, paymentId), { method: "DELETE" }),
    onSuccess: () => refreshAfterAuditedMoneyChange(qc),
    onError: refreshOnConflict(qc),
  });
}

/** GET /leases/:id/payments/:paymentId/refunds: by refundedOn, with deductions, reference and notes (the ledger has neither). */
export function useRefunds(leaseId: string, paymentId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: leaseKeys.refunds(leaseId, paymentId),
    queryFn: ({ signal }) => apiFetch<Refund[]>(refundsPath(leaseId, paymentId), { signal }),
    enabled: options.enabled,
  });
}

/** POST .../refunds (OWNER only): JSON, or multipart with the proof file. Answer has `warnings` and `document`. */
export function useCreateRefund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leaseId, paymentId, body, file = null, category = "" }: { leaseId: string; paymentId: string; body: RefundBody; file?: File | null; category?: string }) =>
      apiFetch<RefundSaved>(refundsPath(leaseId, paymentId), { method: "POST", retry: false, ...paymentRequest(body, file, category) }),
    onSuccess: () => refreshAfterAuditedMoneyChange(qc),
    onError: refreshOnConflict(qc),
  });
}

/** PATCH .../refunds/:refundId (OWNER only). `deductions` replaces the whole list. Answer has `warnings`. */
export function useEditRefund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leaseId, paymentId, refundId, body }: { leaseId: string; paymentId: string; refundId: string; body: Partial<RefundBody> }) =>
      apiFetch<RefundSaved>(`${refundsPath(leaseId, paymentId)}/${encodeURIComponent(refundId)}`, { method: "PATCH", body }),
    onSuccess: () => refreshAfterAuditedMoneyChange(qc),
    onError: refreshOnConflict(qc),
  });
}

/** DELETE .../refunds/:refundId (OWNER only): the refund, its documents, and voids its deduction charges. */
export function useDeleteRefund() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leaseId, paymentId, refundId }: { leaseId: string; paymentId: string; refundId: string }) =>
      apiFetch<Refund>(`${refundsPath(leaseId, paymentId)}/${encodeURIComponent(refundId)}`, { method: "DELETE" }),
    onSuccess: () => refreshAfterAuditedMoneyChange(qc),
    onError: refreshOnConflict(qc),
  });
}

/** POST /leases/:id/charges/:chargeId/adjust (OWNER, or a manager with money.void): voids it and creates the replacement in one step. */
export function useAdjustCharge() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ leaseId, chargeId, body }: { leaseId: string; chargeId: string; body: ChargeAdjustBody }) =>
      apiFetch<ChargeAdjusted>(`${leasePath(leaseId)}/charges/${encodeURIComponent(chargeId)}/adjust`, { method: "POST", retry: false, body }),
    onSuccess: () => refreshAfterAuditedMoneyChange(qc),
    onError: refreshOnConflict(qc),
  });
}
