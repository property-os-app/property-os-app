import {
  centsToAmount,
  currentMonthUTC,
  daysSince,
  formatCurrency,
  formatDate,
  formatMonth,
  formatShortDate,
  isMonth,
  todayUTC,
  toCents,
} from "@/lib/format";
import { paymentFrequencyLabels, plural, unitLabel } from "@/lib/labels";
import { balanceTone, firstRentDate, type BalanceTone } from "@/features/leases/stats";
import { billOnDate } from "@/features/settings/billing";
import { isShortPaid, paidOfChargedText } from "@/features/rent-roll/yearStats";
import type { PaymentTarget } from "@/features/ledger/RecordPaymentModal";
import type { Lease } from "@/types/lease";
import type { RentRollRow, RentRollStatus } from "@/types/rentRoll";

/** UPCOMING: NOT_BILLED rows the automatic billing skips (see billingKind). UI only, not a backend status. */
export type StatusFilter = "all" | RentRollStatus | "UPCOMING";

/** Segment order from the design, plus Upcoming (shown only when such rows exist). */
export const STATUS_FILTERS: StatusFilter[] = ["all", "PAID", "PARTIAL", "UNPAID", "OVERDUE", "NOT_BILLED", "UPCOMING"];

/**
 * How the automatic billing treats a lease this month (API.md, Billing; no proration), in the backend's order:
 * not MONTHLY -> "not-monthly"; due date before the start -> "starts-late"; after the end -> "ends-early"; else "billable".
 */
export type BillingKind = "billable" | "starts-late" | "ends-early" | "not-monthly";

type BillingLease = Pick<Lease, "startDate" | "endDate" | "paymentFrequency">;

export function billingKind(dueDate: string | null, lease: BillingLease | undefined): BillingKind {
  if (!lease) return "billable";
  if (lease.paymentFrequency !== "MONTHLY") return "not-monthly";
  if (dueDate && lease.startDate && dueDate < lease.startDate) return "starts-late";
  if (dueDate && lease.endDate && dueDate > lease.endDate) return "ends-early";
  return "billable";
}

/** A NOT_BILLED row the automatic billing won't bill: its kind and the caption under the "Upcoming" badge. */
export interface UpcomingRow {
  kind: Exclude<BillingKind, "billable">;
  caption: string;
}

/**
 * Why a lease isn't billed this month: "Starts Oct 14 · first rent Nov 1", "Ended Oct 20 · no October rent due"
 * ("Ends" while the end date is still ahead), "Pays weekly · add charges by hand".
 */
export function upcomingCaption(kind: UpcomingRow["kind"], lease: Lease, month: string, today = todayUTC()): string {
  if (kind === "starts-late") return `Starts ${formatShortDate(lease.startDate)} · first rent ${formatShortDate(firstRentDate(lease.startDate, lease.rentDueDay))}`;
  if (kind === "ends-early") {
    const end = lease.endDate ?? "";
    return `${end < today ? "Ended" : "Ends"} ${formatShortDate(end)} · no ${formatMonth(month).split(" ")[0]} rent due`;
  }
  return `Pays ${paymentFrequencyLabels[lease.paymentFrequency].toLowerCase()} · add charges by hand`;
}

/** NOT_BILLED rows the automatic billing skips, by leaseId. Rows whose lease isn't in `leases` count as billable. */
export function upcomingRows(rows: RentRollRow[], leases: Lease[], month: string): Map<string, UpcomingRow> {
  const byId = new Map(leases.map((l) => [l.id, l]));
  const out = new Map<string, UpcomingRow>();
  for (const r of rows) {
    if (r.status !== "NOT_BILLED") continue;
    const lease = byId.get(r.leaseId);
    const kind = billingKind(r.dueDate, lease);
    if (lease && kind !== "billable") out.set(r.leaseId, { kind, caption: upcomingCaption(kind, lease, month) });
  }
  return out;
}

/** The row's segment: UPCOMING for skipped NOT_BILLED rows, else its status. */
export const rowFilterStatus = (r: RentRollRow, upcoming: Map<string, UpcomingRow> | null): Exclude<StatusFilter, "all"> =>
  upcoming?.has(r.leaseId) ? "UPCOMING" : r.status;

/** The ?month= value when it is a valid "YYYY-MM", else the current UTC month (the backend's default). */
export function monthFromParam(param: string | null): string {
  return isMonth(param) ? param : currentMonthUTC();
}

/** True for months before the current UTC month: the page is a snapshot of the month's last day. */
export function isPastMonth(month: string): boolean {
  return isMonth(month) && month < currentMonthUTC();
}

/** True for months after the current UTC month. */
export function isFutureMonth(month: string): boolean {
  return isMonth(month) && month > currentMonthUTC();
}

/**
 * Caption under Paid. Payments pay the oldest charges first, so up to openingBalance of `paid` went to earlier months:
 * "incl. $900.00 toward earlier balance". A row covered by a credit from before: "Covered by earlier credit". Else null.
 */
export function paidCaption(r: RentRollRow): string | null {
  const opening = toCents(r.openingBalance);
  const paid = toCents(r.paid);
  if (opening > 0 && paid > 0) return `incl. ${formatCurrency(centsToAmount(Math.min(paid, opening)))} toward earlier balance`;
  if (paid === 0 && opening < 0 && r.status === "PAID") return "Covered by earlier credit";
  return null;
}

/**
 * The card's small third line, under "Rent due" and "Paid this month"; null in the normal case (everything due paid with
 * this month's cash). Payments pay the oldest charges first, so of `paid`: first the balance from before the month, then this
 * month's charges (after any earlier credit), the rest is credit. Parts, joined with " · ":
 * - rentPaid < charged: "Rent paid $Y of $X".
 * - paid ≠ rentPaid: what explains the gap: "Includes $Z toward earlier months" / "… paid in advance" (both: "… and …"),
 *   "$Z covered by earlier credit", "$Z paid after this month" (a later payment that paid this month's charges).
 */
export function cardMoneyNote(r: RentRollRow): string | null {
  const charged = toCents(r.charged);
  const paid = toCents(r.paid);
  const rentPaid = toCents(r.rentPaid);
  const opening = toCents(r.openingBalance);
  const money = (cents: number) => formatCurrency(centsToAmount(cents));
  const parts: string[] = [];
  if (isShortPaid(r)) parts.push(`Rent paid ${paidOfChargedText(r)}`);
  if (paid !== rentPaid) {
    const creditUsed = Math.min(Math.max(-opening, 0), charged);
    const towardEarlier = Math.min(paid, Math.max(opening, 0));
    const cashToMonth = Math.min(paid - towardEarlier, Math.max(charged - creditUsed, 0));
    const inAdvance = paid - towardEarlier - cashToMonth;
    const paidLater = Math.max(0, rentPaid - creditUsed - cashToMonth);
    const includes = [
      towardEarlier > 0 ? `${money(towardEarlier)} toward earlier months` : null,
      inAdvance > 0 ? `${money(inAdvance)} paid in advance` : null,
    ].filter(Boolean);
    if (includes.length > 0) parts.push(`Includes ${includes.join(" and ")}`);
    if (creditUsed > 0 && rentPaid > 0) parts.push(`${money(Math.min(creditUsed, rentPaid))} covered by earlier credit`);
    if (paidLater > 0) parts.push(`${money(paidLater)} paid after this month`);
  }
  return parts.length > 0 ? parts.join(" · ") : null;
}

/** The list bar's count: "20 leases", or "5 of 20 leases" when search or a filter hides some. */
export function leaseCountText(shown: number, total: number): string {
  return shown === total ? plural(total, "lease") : `${shown.toLocaleString("en-US")} of ${plural(total, "lease")}`;
}

/**
 * A row's balance colour by the shared rule (`balanceTone`): $0 or credit green, owed but not overdue orange, OVERDUE red.
 * The row's status says whether it is overdue (as of today, or at month end in a past month).
 */
export function rowBalanceTone(r: RentRollRow): BalanceTone {
  const cents = toCents(r.balance);
  if (cents < 0) return balanceTone({ kind: "credit" });
  if (cents === 0) return balanceTone({ kind: "none" });
  if (r.status === "OVERDUE") return balanceTone({ kind: "overdue", since: r.oldestUnpaidDueDate ?? "" });
  return balanceTone({ kind: "future", next: r.oldestUnpaidDueDate ?? "" });
}

/** Rows per segment (all rows of the month, before search). NOT_BILLED counts only rows the automatic billing will bill. */
export function statusCounts(rows: RentRollRow[], upcoming: Map<string, UpcomingRow> | null): Record<StatusFilter, number> {
  const counts: Record<StatusFilter, number> = { all: rows.length, PAID: 0, PARTIAL: 0, UNPAID: 0, OVERDUE: 0, NOT_BILLED: 0, UPCOMING: 0 };
  for (const r of rows) counts[rowFilterStatus(r, upcoming)] += 1;
  return counts;
}

/** Same fields as the API search, except co-tenants (rows only carry the primary tenant). */
export const rowSearchText = (r: RentRollRow) => [r.leaseNumber, r.unit.unitNumber, `${unitLabel(r.unit.unitNumber)}`, r.primaryTenant?.fullName];

/** Leases that owe something (balance > 0), for the Outstanding KPI chip. */
export const owingCount = (rows: RentRollRow[]) => rows.filter((r) => toCents(r.balance) > 0).length;

/**
 * Totals row over the visible rows, in integer cents. `billed`: rows that are not NOT_BILLED.
 * `owedCents` sums the positive balances (like the summary's `outstandingBalance`, so it matches the Outstanding KPI when
 * nothing is filtered); `creditCents` sums the credits (negative balances) as a positive number.
 */
export function rowTotals(rows: RentRollRow[]) {
  return rows.reduce(
    (t, r) => {
      const balance = toCents(r.balance);
      return {
        billed: t.billed + (r.status === "NOT_BILLED" ? 0 : 1),
        openingCents: t.openingCents + toCents(r.openingBalance),
        chargedCents: t.chargedCents + toCents(r.charged),
        paidCents: t.paidCents + toCents(r.paid),
        owedCents: t.owedCents + (balance > 0 ? balance : 0),
        creditCents: t.creditCents + (balance < 0 ? -balance : 0),
      };
    },
    { billed: 0, openingCents: 0, chargedCents: 0, paidCents: 0, owedCents: 0, creditCents: 0 },
  );
}

/**
 * Caption of a NOT_BILLED row (API.md, Billing; bill date = due date − billingLeadDays):
 * past month -> "Not billed · add rent by hand" (the automatic billing never bills earlier months);
 * no lead days (managers can't read the setting) -> "Due Nov 25 · bills automatically before then";
 * bill date ahead -> "Bills automatically on Nov 11"; bill date reached -> "Bills on the next daily run".
 */
export function notBilledCaption(dueDate: string | null, pastMonth: boolean, leadDays: number | null, today = todayUTC()): string {
  if (pastMonth) return "Not billed · add rent by hand";
  if (!dueDate) return "Not billed yet";
  if (leadDays === null) return `Due ${formatShortDate(dueDate)} · bills automatically before then`;
  const billOn = billOnDate(dueDate, leadDays);
  return billOn && billOn > today ? `Bills automatically on ${formatShortDate(billOn)}` : "Bills on the next daily run";
}

/**
 * "Status date" column: last payment (Paid, Partial), "{n} days overdue" ("Unpaid at month end" in a past month),
 * "Due {date}", or when the automatic billing bills it (notBilledCaption; `leadDays` null for managers).
 */
export function statusDate(
  r: RentRollRow,
  pastMonth = false,
  leadDays: number | null = null,
  today = todayUTC(),
): { text: string | null; tone: "danger" | "muted" | "default" } {
  switch (r.status) {
    case "PAID":
    case "PARTIAL":
      return { text: r.lastPaymentDate ? formatDate(r.lastPaymentDate) : null, tone: "default" };
    case "OVERDUE": {
      // A past month is a snapshot of its last day, so counting days to today would grow forever.
      if (pastMonth) return { text: "Unpaid at month end", tone: "danger" };
      // Overdue is decided on UTC today; the count uses local calendar days (daysSince, at least 1).
      return { text: `${plural(daysSince(r.oldestUnpaidDueDate), "day")} overdue`, tone: "danger" };
    }
    case "UNPAID":
      return { text: r.dueDate ? `Due ${formatDate(r.dueDate)}` : null, tone: "default" };
    case "NOT_BILLED":
      return { text: notBilledCaption(r.dueDate, pastMonth, leadDays, today), tone: "muted" };
  }
}

/** "{tenant}, Unit {n}, {property}". */
export const rowLabel = (r: RentRollRow) => `${r.primaryTenant?.fullName ?? "No tenant"}, ${unitLabel(r.unit.unitNumber)}, ${r.unit.property.name}`;

/** Record payment choices from the month's rows (balance = the row's balance at month end). */
export const paymentTargets = (rows: RentRollRow[]): PaymentTarget[] =>
  rows.map((r) => ({
    leaseId: r.leaseId,
    label: rowLabel(r),
    unitNumber: r.unit.unitNumber,
    tenantName: r.primaryTenant?.fullName ?? "No tenant",
    detail: `${unitLabel(r.unit.unitNumber)}, ${r.unit.property.name}`,
    leaseNumber: r.leaseNumber,
    balance: r.balance,
  }));

/** What part of the month's payments went to older balances or ahead of this month's charges (integer cents). */
export interface CollectionBreakdown {
  towardEarlierCents: number;
  inAdvanceCents: number;
}

/**
 * Per row: towardEarlier = min(paid, max(openingBalance, 0)); inAdvance = max(0, paid - max(openingBalance, 0) - charged).
 * Summed over all rows of the month (not the filtered ones), so it matches `summary.collected`.
 */
export function collectionBreakdown(rows: RentRollRow[]): CollectionBreakdown {
  let towardEarlierCents = 0;
  let inAdvanceCents = 0;
  for (const r of rows) {
    const paid = toCents(r.paid);
    const owedBefore = Math.max(toCents(r.openingBalance), 0);
    towardEarlierCents += Math.min(paid, owedBefore);
    inAdvanceCents += Math.max(0, paid - owedBefore - toCents(r.charged));
  }
  return { towardEarlierCents, inAdvanceCents };
}

/** "Includes $200.00 toward earlier balances and $50.00 paid in advance" (non-zero parts only); null when both are 0. */
/** Under "Collected": "incl. $500.00 from deposits" when deposits were applied to balances this month; null otherwise. */
/** "Refunded $X" under a paid figure when its payments had refunds (paid figures are net of them); null otherwise. */
export function refundedText(refunded: string | null | undefined): string | null {
  return toCents(refunded) > 0 ? `Refunded ${formatCurrency(refunded)}` : null;
}

export function depositAppliedNote(depositApplied: string | undefined): string | null {
  return toCents(depositApplied) > 0 ? `incl. ${formatCurrency(depositApplied)} from deposits` : null;
}

/**
 * Under "Deposits held": "incl. $300.00 pet · 4 leases" (security + pet of ACTIVE leases and ended ones not settled yet;
 * ", as of today" on another month: the figure ignores the month).
 */
export function depositsHeldNote(petDepositsHeld: string | undefined, count: number, isCurrent: boolean): string {
  const pet = toCents(petDepositsHeld) > 0 ? `incl. ${formatCurrency(petDepositsHeld)} pet · ` : "";
  return `${pet}${plural(count, "lease")}${isCurrent ? "" : ", as of today"}`;
}

export function collectionNote({ towardEarlierCents, inAdvanceCents }: CollectionBreakdown): string | null {
  const parts = [
    towardEarlierCents > 0 ? `${formatCurrency(centsToAmount(towardEarlierCents))} toward earlier balances` : null,
    inAdvanceCents > 0 ? `${formatCurrency(centsToAmount(inAdvanceCents))} paid in advance` : null,
  ].filter(Boolean);
  return parts.length > 0 ? `Includes ${parts.join(" and ")}` : null;
}
