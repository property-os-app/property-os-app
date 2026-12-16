import { AlertCircle } from "lucide-react";
import { Num } from "@/components/atoms";
import { cn } from "@/lib/cn";
import { cellDescription, cellDueDate, cellTenants, isReservedRow, isShortPaid, owesText, shortMonth, shownCell, toneOf, type UnpaidSince } from "@/features/rent-roll/yearStats";
import type { RentRollYearRow } from "@/types/rentRoll";

const LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

/**
 * The phone card's 12-month strip: one small square per month (J F M …) with the desktop's colour rules (problems stand out,
 * paid calm, vacant / reserved striped) and a dot on OVERDUE. Spans with list roles (it sits inside ListCard's note line),
 * each read as the full cell text with the month's tenant. Under it, one line per month that isn't fully paid, by the desktop
 * cells' rule: "Dec · Owes $1,900.00", red with the icon when overdue, orange when due. Hidden from screen readers (the squares say it).
 */
export function MonthStrip({ row, year, unpaidSince }: { row: RentRollYearRow; year: number; unpaidSince: UnpaidSince }) {
  const reserved = isReservedRow(row);
  const short = row.months.map((raw) => shownCell(row, raw)).filter(isShortPaid);
  return (
    <>
      <span role="list" aria-label={`Payments in ${year}`} className="mt-2 grid grid-cols-12 gap-1">
        {row.months.map((raw, i) => {
          const c = shownCell(row, raw);
          const tone = toneOf(c, reserved);
          return (
            <span
              key={c.month}
              role="listitem"
              className={cn("relative flex h-6 min-w-0 items-center justify-center rounded-sm border text-caption font-semibold", tone.swatch, tone.cell, "shadow-none")}
            >
              <span aria-hidden>{LETTERS[i]}</span>
              <span className="sr-only">{cellDescription(c, { reserved, tenants: cellTenants(row, c), dueDate: cellDueDate(row, c, unpaidSince) })}</span>
              {c.status === "OVERDUE" && <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-danger ring-2 ring-surface-1" />}
            </span>
          );
        })}
      </span>
      {short.length > 0 && (
        <span aria-hidden className="mt-2 flex flex-col gap-0.5">
          {short.map((c) => (
            <span key={c.month} className={cn("flex items-center gap-1 text-small", c.status === "OVERDUE" ? "font-semibold text-danger" : "text-warning")}>
              {c.status === "OVERDUE" && <AlertCircle size={12} strokeWidth={2} className="shrink-0" />}
              <Num>{`${shortMonth(c.month)} · ${owesText(c.remaining)}`}</Num>
            </span>
          ))}
        </span>
      )}
    </>
  );
}
