import { PieChart } from "lucide-react";
import { Overline, Skeleton } from "@/components/atoms";
import { Card, CardHeader, EmptyState, InlineError } from "@/components/molecules";
import { HBarList } from "@/components/organisms";
import { errorText } from "@/lib/api";
import { centsToAmount, formatCurrency, formatPercent, toCents } from "@/lib/format";
import type { ExpenseSummary } from "@/types/expense";

export interface CategoryBreakdownProps {
  summary: ExpenseSummary | undefined;
  pending: boolean;
  error: unknown;
  onRetry: () => void;
  /** "Year to date", "Last month"… */
  periodLabel: string;
}

const money = (cents: number) => formatCurrency(centsToAmount(cents));

/**
 * Side card for the range (approved, non-voided expenses): "By type" (each type's label, "Deductible" / "Not deductible",
 * amount and %) and "By category" (label, amount, %), both ranked bar lists, largest first. Labels come from the summary.
 */
export function CategoryBreakdown({ summary, pending, error, onRetry, periodLabel }: CategoryBreakdownProps) {
  return (
    <Card>
      <CardHeader title="Breakdown" description={periodLabel} />
      {pending ? (
        <div className="flex flex-col gap-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-9" />
          ))}
        </div>
      ) : error ? (
        <InlineError title="Couldn't load the breakdown" description={errorText(error)} onRetry={onRetry} />
      ) : !summary || summary.byCategory.length === 0 ? (
        <EmptyState icon={<PieChart strokeWidth={1.5} />} title="No approved expenses" description="Nothing approved in this period yet. Pending expenses count once approved." />
      ) : (
        <div className="flex flex-col gap-5">
          <section className="flex flex-col gap-2" aria-label="By type">
            <Overline>By type</Overline>
            <HBarList
              stacked
              items={summary.byType.map((t) => ({
                key: t.type,
                // The built-in labels already say it ("CPA expense (deductible)", "Not deductible"); custom ones get the flag.
                label: /deductible/i.test(t.label) ? t.label : `${t.label} · ${t.taxDeductible ? "Deductible" : "Not deductible"}`,
                value: toCents(t.total),
                detail: formatPercent(t.percent),
              }))}
              format={money}
            />
          </section>
          <section className="flex flex-col gap-2" aria-label="By category">
            <Overline>By category</Overline>
            <HBarList
              stacked
              items={summary.byCategory.map((c) => ({ key: c.category, label: c.label, value: toCents(c.total), detail: formatPercent(c.percent) }))}
              format={money}
            />
          </section>
        </div>
      )}
    </Card>
  );
}
