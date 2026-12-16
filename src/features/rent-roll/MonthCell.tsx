import { AlertCircle } from "lucide-react";
import { Dash, Num } from "@/components/atoms";
import { formatCurrency, toCents } from "@/lib/format";
import { cellDescription, cellDisplay, isShortPaid, owesText, paidOfChargedText } from "@/features/rent-roll/yearStats";
import { cn } from "@/lib/cn";
import type { RentRollYearCell } from "@/types/rentRoll";

export interface MonthCellProps {
  cell: RentRollYearCell;
  /** A reserved unit: its vacant months read "Reserved". */
  reserved?: boolean;
  /** Who the month belongs to ("John Smith → Sarah Lee"), for the tooltip and screen readers. */
  tenants?: string;
  /** The month's due date when known (`cellDueDate`), for "Overdue since …" / "Due …" in the tooltip. */
  dueDate?: string | null;
}

/** A main line with a small one under it, right-aligned: month cells, subtotals and the total row. */
function TwoLines({ main, small, smallClassName = "text-text-secondary" }: { main: string; small: string; smallClassName?: string }) {
  return (
    <span className="inline-flex flex-col items-end whitespace-nowrap leading-tight">
      <Num>{main}</Num>
      <Num className={cn("text-overline font-normal normal-case tracking-tight", smallClassName)}>{small}</Num>
    </span>
  );
}

/**
 * A month in the subtotal and total rows: the amount collected; under it "Owes $X" in red when anything of that month is
 * still owed, else "of $charged" when less came in than was charged. The tooltip names paid and charged.
 */
export function MonthTotal({ paid, charged, owed }: { paid: string; charged: string; owed: string }) {
  const owes = toCents(owed) > 0;
  const short = toCents(paid) < toCents(charged);
  return (
    <span className="inline-flex py-1 text-small leading-tight [font-weight:inherit]" title={`Paid ${formatCurrency(paid)} of ${formatCurrency(charged)}`}>
      {owes ? (
        <TwoLines main={formatCurrency(paid)} small={owesText(owed)} smallClassName="text-danger" />
      ) : short ? (
        <TwoLines main={formatCurrency(paid)} small={`of ${formatCurrency(charged)}`} />
      ) : (
        <Num>{formatCurrency(paid)}</Num>
      )}
    </span>
  );
}

/**
 * One month in the yearly table: the amount paid in full ("$2,000.00"), or "Owes $1,033.00" over a small "Paid $867.00 of $1,900.00" when it isn't fully paid (vacant / reserved months are stripes, future
 * months empty, a Dash outside a lease), an alert icon on OVERDUE. The background comes from `monthCellClass` (SpreadsheetTable
 * `cellClassName`). The tooltip and screen-reader text carry the exact amounts and the month's tenant, so status is never
 * told by colour alone. Not clickable on its own: the row opens the current lease.
 */
export function MonthCell({ cell, reserved = false, tenants, dueDate }: MonthCellProps) {
  const text = cellDisplay(cell);
  const description = cellDescription(cell, { reserved, tenants, dueDate });
  return (
    <>
      <span aria-hidden title={description} className="flex min-h-5 items-center justify-end gap-1">
        {cell.status === "OVERDUE" && <AlertCircle size={12} strokeWidth={2} className="shrink-0" />}
        {text === null ? <Dash /> : text !== "" && isShortPaid(cell) ? <TwoLines main={text} small={`Paid ${paidOfChargedText(cell)}`} /> : text}
      </span>
      <span className="sr-only">{description}</span>
    </>
  );
}
