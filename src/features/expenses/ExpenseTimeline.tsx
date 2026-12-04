import { Caption, Small } from "@/components/atoms";
import { formatTimestampDate } from "@/lib/format";
import { expenseTimeline } from "@/features/expenses/expenseText";
import type { Expense } from "@/types/expense";

/** The approval timeline as a left-ruled list. */
export function ExpenseTimeline({ expense }: { expense: Expense }) {
  return (
    <ol className="m-0 flex list-none flex-col gap-3 border-l border-border-subtle p-0 pl-4">
      {expenseTimeline(expense).map((h) => (
        <li key={h.label} className="flex flex-col gap-0.5">
          <Small className="font-semibold text-text-primary">{h.label}</Small>
          {h.when && <Caption>{formatTimestampDate(h.when)}</Caption>}
          {h.reason && <Small>Reason: {h.reason}</Small>}
        </li>
      ))}
    </ol>
  );
}
