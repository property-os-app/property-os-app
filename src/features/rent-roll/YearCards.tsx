import type { ReactNode } from "react";
import { Badge, Num } from "@/components/atoms";
import { ListCard } from "@/components/molecules";
import { CardList } from "@/components/organisms";
import { cn } from "@/lib/cn";
import { formatCurrency, toCents } from "@/lib/format";
import { groupAccent, type AccentOrder } from "@/lib/groupAccent";
import { unitLabel } from "@/lib/labels";
import { MonthStrip } from "@/features/rent-roll/MonthStrip";
import { groupCountText, isReservedRow, leaseTenantLabel, owedOf, owesText, renewalAlertLabels, renewalAlertTone, rowTitle, yearRowKey, type PropertyGroup, type UnpaidSince } from "@/features/rent-roll/yearStats";
import type { RentRollYearResponse, RentRollYearRow, RentRollYearTotals } from "@/types/rentRoll";

/** One item of the phone list: a property's subtotal card (before its rows) or a row card. */
type Item = { kind: "property"; group: PropertyGroup } | { kind: "row"; row: RentRollYearRow };

/** "Owes $X" in red when anything of the year is still owed, else "of $Y"; then "late fees $Z" and "refunded $R" when there are any, one per line: full amounts side by side would squeeze the title. */
function amountCaption(charged: string, owed: string, refunded: string, lateFees = "0.00") {
  return (
    <>
      {toCents(owed) > 0 ? <span className="text-danger">{owesText(owed)}</span> : <>of {formatCurrency(charged)}</>}
      {toCents(lateFees) !== 0 && <span className="block">late fees {formatCurrency(lateFees)}</span>}
      {toCents(refunded) > 0 && <span className="block">refunded {formatCurrency(refunded)}</span>}
    </>
  );
}

/** "Paid $X" with the caption under it, for the total and subtotal cards. `rows`: every row behind the totals, not only the filtered ones. */
function totalsAmount(t: RentRollYearTotals, rows: readonly RentRollYearRow[]) {
  return {
    label: "Paid",
    value: <Num>{formatCurrency(t.totalPaid)}</Num>,
    caption: amountCaption(t.totalCharged, owedOf(rows).total, t.totalRefunded, t.lateFees),
  };
}

export interface YearCardsProps {
  data: RentRollYearResponse | undefined;
  groups: PropertyGroup[];
  year: number;
  state: "ideal" | "loading" | "empty" | "error";
  empty: { title: string; description: string; action?: ReactNode };
  error: { title: string; description?: string; onRetry?: () => void };
  /** Under the list (the "totals include all units" note). */
  note?: ReactNode;
  onOpen: (row: RentRollYearRow) => void;
  /** Property order for the accent colours (`accentOrderOf` the property list), the same as the table's. */
  accentOrder?: AccentOrder;
  /** Each lease's oldest unpaid due date, for "Overdue since …" (empty while the leases load). */
  unpaidSince: UnpaidSince;
}

/**
 * The yearly rent roll on phones (CardList): the grand total card on top, then per property a subtotal card followed by
 * one card per unit: the current tenant (or "Vacant" / "Reserved" with a grey badge), the unit,
 * the 12-month strip with a line per month that isn't fully paid ("Dec · Owes $1,900.00"), the year's paid total and the renewal alert. A tap opens the current lease (or the Unit drawer).
 */
export function YearCards({ data, groups, year, state, empty, error, note, onOpen, accentOrder, unpaidSince }: YearCardsProps) {
  const items: Item[] = groups.flatMap((g) => [{ kind: "property", group: g } as Item, ...g.rows.map((row): Item => ({ kind: "row", row }))]);
  return (
    <>
      <CardList<Item>
        caption={`Rent roll, ${year}`}
        rows={items}
        rowKey={(it) => (it.kind === "property" ? `property-${it.group.property.id}` : yearRowKey(it.row))}
        state={state}
        empty={empty}
        error={error}
        summary={
          data && state === "ideal" ? <ListCard className="mb-3 bg-surface-2" title={`Total ${year}`} subtitle="All properties in scope" amount={totalsAmount(data.totals, data.rows)} /> : undefined
        }
        renderCard={(it) => {
          if (it.kind === "property") {
            const g = it.group;
            // A band like the table's: tinted, the property's accent bar, extra space above every property but the first.
            const first = groups[0]?.property.id === g.property.id;
            return (
              <ListCard
                className={cn("bg-surface-3", groupAccent(g.property.id, accentOrder).barClass, !first && "mt-4")}
                title={g.property.name}
                subtitle={`Property total · ${groupCountText(g.rows)}`}
                amount={totalsAmount(g.totals, data?.rows.filter((r) => r.unit.property.id === g.property.id) ?? [])}
              />
            );
          }
          const r = it.row;
          const names = rowTitle(r);
          const reserved = isReservedRow(r);
          return (
            <ListCard
              title={r.lease ? leaseTenantLabel(r.lease, true) : names}
              subtitle={unitLabel(r.unit.unitNumber)}
              muted={!r.lease}
              badge={
                reserved ? <Badge tone="neutral">Reserved</Badge> : r.renewalAlert ? <Badge tone={renewalAlertTone[r.renewalAlert]}>{renewalAlertLabels[r.renewalAlert]}</Badge> : undefined
              }
              amount={{ label: `Paid ${year}`, value: <Num>{formatCurrency(r.totalPaid)}</Num>, caption: amountCaption(r.totalCharged, owedOf([r]).total, r.totalRefunded) }}
              note={<MonthStrip row={r} year={year} unpaidSince={unpaidSince} />}
              onOpen={() => onOpen(r)}
              openLabel={r.lease ? `Open lease ${r.lease.leaseNumber}, ${names}` : `Open ${unitLabel(r.unit.unitNumber)}, ${names.toLowerCase()}`}
            />
          );
        }}
      />
      {note && <p className="text-small text-text-secondary">{note}</p>}
    </>
  );
}
