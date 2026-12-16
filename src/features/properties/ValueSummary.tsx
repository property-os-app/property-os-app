import { Dash, FitNumber, Skeleton } from "@/components/atoms";
import { InlineError, KpiCard } from "@/components/molecules";
import { errorText } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { gainInfo, type GainInfo } from "@/features/properties/gainInfo";
import { usePropertyValueSummary } from "@/features/properties/hooks";

/** The total gain as a KPI value: arrow and amount (the percent is in the note), read as "Up" or "Down". */
function GainValue({ gain }: { gain: GainInfo }) {
  if (gain.direction === "flat") return <>{gain.text}</>;
  return (
    <span className="flex items-baseline gap-1.5">
      <span aria-hidden className="text-h3">
        {gain.direction === "up" ? "▲" : "▼"}
      </span>
      <span className="sr-only">{gain.direction === "up" ? "Up" : "Down"}</span>
      <span className="min-w-0 flex-1">
        <FitNumber>{gain.text}</FitNumber>
      </span>
    </span>
  );
}

/**
 * Owner only: the first three cards of the Properties KpiRow (Total purchase price, Total current value, Total gain) from
 * GET /properties/value-summary. It loads and fails on its own; filters don't change it.
 */
export function ValueSummaryCards() {
  const query = usePropertyValueSummary();
  const s = query.data;
  if (query.isError && !s) {
    return (
      <div className="col-span-2 lg:col-span-3">
        <InlineError title="Couldn't load the portfolio value" description={errorText(query.error)} onRetry={() => void query.refetch()} />
      </div>
    );
  }
  if (!s || s.withValueCount === 0) {
    const value = s ? <Dash /> : <Skeleton className="h-10 w-32 max-w-full" />;
    return (
      <>
        <KpiCard label="Total purchase price" value={value} note={s ? `0 of ${s.propertyCount} properties have values` : undefined} />
        <KpiCard label="Total current value" value={value} note={s ? "Add a purchase price and a current value to a property" : undefined} />
        <KpiCard label="Total gain" value={value} />
      </>
    );
  }
  const gain = gainInfo(s.totalValueChange, null);
  return (
    <>
      <KpiCard label="Total purchase price" value={formatCurrency(s.totalPurchasePrice)} note="Only properties with both values" />
      <KpiCard
        label="Total current value"
        value={formatCurrency(s.totalCurrentValue)}
        note={`${s.withValueCount} of ${s.propertyCount} properties have values${s.withoutValueCount > 0 ? ` (${s.withoutValueCount} without)` : ""}`}
      />
      <KpiCard
        label="Total gain"
        tone={gain?.direction === "up" ? "success" : gain?.direction === "down" ? "danger" : "default"}
        value={gain ? <GainValue gain={gain} /> : <Dash />}
        note={s.valueChangePercent && gain?.direction !== "flat" ? `${s.valueChangePercent.replace(/^-/, "")}% of the purchase price` : undefined}
      />
    </>
  );
}
