import type { ReactNode } from "react";
import { KpiCard } from "@/components/molecules";
import { centsToAmount, formatCurrency, formatPercent } from "@/lib/format";
import { plural } from "@/lib/labels";
import { portfolioTotals } from "@/features/properties/portfolio";
import { occupancy, type UnitCounts } from "@/features/properties/stats";
import type { Lease } from "@/types/lease";
import type { Property } from "@/types/property";

const money = (cents: number | null) => formatCurrency(cents === null ? null : centsToAmount(cents));
const properties = (n: number) => plural(n, "property", "properties");

export interface PortfolioCardsProps {
  properties: Property[];
  units: UnitCounts;
  leases: Lease[];
  /** False while loading or when it failed: no captions, and `kpi` shows the placeholder. */
  ready: boolean;
  kpi: (value: ReactNode) => ReactNode;
}

/** Owner only: the four cards of the Properties KpiRow, over every property (filters don't change them). */
export function PortfolioCards({ properties: list, units, leases, ready, kpi }: PortfolioCardsProps) {
  const t = portfolioTotals(list, leases);
  const note = (text: string) => (ready ? text : undefined);
  return (
    <>
      <KpiCard
        label="Total purchase price"
        value={kpi(money(t.purchaseCents))}
        note={note(`${properties(t.propertyCount)}${t.withoutPrice > 0 ? ` · ${t.withoutPrice} without a price` : ""}`)}
      />
      <KpiCard label="Occupancy" value={kpi(formatPercent(occupancy(units)))} note={note(`${units.OCCUPIED} of ${plural(units.total, "unit")} occupied`)} />
      <KpiCard label="Monthly rent" value={kpi(money(t.monthlyCents))} note={note(`${money(t.yearlyCents)} / year`)} />
      <KpiCard
        label="Gross yield"
        hint="Yearly rent divided by what you paid for the properties. Doesn't include expenses."
        value={kpi(formatPercent(t.grossYield))}
        note={note(`Yearly rent ÷ purchase price · ${properties(t.yieldCount)}`)}
      />
    </>
  );
}
