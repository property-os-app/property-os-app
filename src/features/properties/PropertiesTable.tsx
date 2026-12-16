import { useMemo, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { Badge, Caption, Dash, Num, Small } from "@/components/atoms";
import { ListCard } from "@/components/molecules";
import { CardList, DataTable, type Column, type DataTableProps } from "@/components/organisms";
import { centsToAmount, formatCurrency, formatDate, formatPercent } from "@/lib/format";
import { propertyTypeLabels } from "@/lib/labels";
import { useIsMobile } from "@/lib/useIsMobile";
import { MergedSortHeader } from "@/features/shared/MergedSortHeader";
import { factsLine, formatCount, homeStats } from "@/features/properties/facts";
import { Gain } from "@/features/properties/Gain";
import type { PropertyRow } from "@/features/properties/PropertyCard";
import type { PropertyPageState } from "@/features/properties/PropertyDetailPage";
import { PropertyRowActions } from "@/features/properties/PropertyRowMenu";
import { PropertyTags } from "@/features/properties/PropertyTags";
import { formatAddress, propertyStatus } from "@/features/properties/stats";
import type { Property } from "@/types/property";

type Props = Pick<DataTableProps<PropertyRow>, "rows" | "state" | "sort" | "onSortChange" | "empty" | "error" | "footer"> & {
  /** Owner: the purchase and value columns. */
  showMoney: boolean;
  onEdit?: (property: Property) => void;
};

const fromProperties: PropertyPageState = { from: "properties" };

const rentText = (r: PropertyRow) => formatCurrency(centsToAmount(r.rentCents));

/** Two lines in one cell (a value and a small one under it), or a dash when neither is set. */
function TwoLines({ top, bottom }: { top: ReactNode; bottom: ReactNode }) {
  if (!top && !bottom) return <Dash />;
  return (
    <>
      <Num className="block">{top || <Dash />}</Num>
      {bottom && <Caption className="block tabular">{bottom}</Caption>}
    </>
  );
}

const nameColumn: Column<PropertyRow> = {
  key: "name",
  header: "Name",
  sortable: true,
  // Takes the room the other columns leave; long text is cut with "…".
  className: "w-full min-w-36 max-w-0",
  cell: ({ property: p }) => {
    const line = `${propertyTypeLabels[p.propertyType]} · ${formatAddress(p)}`;
    return (
      <div className="flex flex-col py-2">
        <span className="truncate font-semibold" title={p.name}>
          {p.name}
        </span>
        <Small className="truncate" title={line}>
          {line}
        </Small>
      </div>
    );
  },
};

const roomsColumn: Column<PropertyRow> = {
  key: "rooms",
  header: "Beds/baths",
  // One per line, so the column stays narrow.
  cell: (r) => {
    const [first, second] = homeStats({ ...r.property, squareFeet: null }).map((s) => `${s.value} ${s.label}`);
    return <TwoLines top={first} bottom={second} />;
  },
};

const countyColumn: Column<PropertyRow> = { key: "county", header: "County", wideOnly: true, cell: (r) => r.property.county ?? <Dash /> };
const closingColumn: Column<PropertyRow> = {
  key: "purchaseDate",
  header: "Closing date",
  sortable: true,
  cell: (r) => (r.property.purchaseDate ? formatDate(r.property.purchaseDate) : <Dash />),
};

/**
 * Table view of the Properties list (cards on phones). Row / card opens the detail page. Related values share a column (each
 * keeps its own sort in the header), so it fits from 1280px without a sideways scroll; from 1440px one more column shows.
 */
export function PropertiesTable({ showMoney, onEdit, ...props }: Props) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const { sort, onSortChange } = props;

  const actions = (p: Property) => <PropertyRowActions property={p} onView={() => void navigate(`/properties/${p.id}`, { state: fromProperties })} onEdit={onEdit} />;

  const columns = useMemo<Column<PropertyRow>[]>(() => {
    const merged = (keys: [string, string][]) => <MergedSortHeader sort={sort} onSortChange={onSortChange} keys={keys} />;
    const size: Column<PropertyRow> = {
      key: "size",
      header: merged([["squareFeet", "Sqft"], ["yearBuilt", "Built"]]),
      cell: ({ property: p }) => <TwoLines top={p.squareFeet !== null && `${formatCount(p.squareFeet)} sqft`} bottom={p.yearBuilt !== null && `Built ${p.yearBuilt}`} />,
    };
    const units: Column<PropertyRow> = {
      key: "units",
      header: merged([["units", "Units"], ["occupancy", "Occupancy"]]),
      cell: ({ property: p, occupancy }) => <TwoLines top={`${p.occupiedUnitCount} of ${p.unitCount}`} bottom={occupancy !== null && `${formatPercent(occupancy)} occupied`} />,
    };
    const rent: Column<PropertyRow> = { key: "rent", header: "Monthly rent", align: "right", wideOnly: showMoney, cell: rentText };
    if (!showMoney) return [nameColumn, roomsColumn, size, countyColumn, units, rent, closingColumn];
    return [
      nameColumn,
      size,
      units,
      rent,
      {
        key: "purchased",
        header: merged([["purchasePrice", "Price"], ["purchaseDate", "Closing"]]),
        cell: ({ property: p }) => <TwoLines top={p.purchasePrice !== null && formatCurrency(p.purchasePrice)} bottom={p.purchaseDate && formatDate(p.purchaseDate)} />,
      },
      {
        key: "value",
        header: merged([["value", "Value"], ["gain", "Gain"]]),
        cell: ({ property: p }) =>
          p.currentValue === null ? (
            <Dash />
          ) : (
            <>
              <Num className="block font-semibold">{formatCurrency(p.currentValue)}</Num>
              <Gain change={p.valueChange} percent={p.valueChangePercent} className="block text-caption" />
            </>
          ),
      },
    ];
  }, [showMoney, sort, onSortChange]);

  if (isMobile) {
    return (
      <CardList
        rows={props.rows}
        state={props.state}
        empty={props.empty}
        error={props.error}
        footer={props.footer}
        rowKey={(r) => r.property.id}
        caption="Properties"
        renderCard={(r) => {
          const p = r.property;
          const status = propertyStatus(r.counts);
          const facts = factsLine(p);
          return (
            <ListCard
              href={`/properties/${p.id}`}
              openLabel={`Open property ${p.name}`}
              renderLink={(href, linkProps) => <Link to={href} state={fromProperties} {...linkProps} />}
              title={p.name}
              subtitle={formatAddress(p)}
              badge={
                <>
                  <Badge tone={status.tone}>{status.label}</Badge>
                  <PropertyTags property={p} />
                </>
              }
              facts={[
                { label: "Occupied", value: <Num>{`${p.occupiedUnitCount} of ${p.unitCount}`}</Num> },
                { label: "Monthly rent", value: <Num>{rentText(r)}</Num> },
              ]}
              note={
                <span className="flex flex-col gap-1.5 empty:hidden">
                  {facts && <span className="text-text-secondary">{facts}</span>}
                  {showMoney && p.currentValue !== null && (
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-small text-text-secondary">
                      Value <Num className="font-semibold text-text-primary">{formatCurrency(p.currentValue)}</Num>
                      <Gain chip change={p.valueChange} percent={p.valueChangePercent} />
                    </span>
                  )}
                  {showMoney && p.purchasePrice !== null && <span className="tabular">Purchase price {formatCurrency(p.purchasePrice)}</span>}
                  {p.purchaseDate && <span>Closing date {formatDate(p.purchaseDate)}</span>}
                </span>
              }
              actions={actions(p)}
            />
          );
        }}
      />
    );
  }
  return (
    <DataTable
      {...props}
      columns={[...columns, { key: "actions", header: <span className="sr-only">Actions</span>, align: "right", width: 100, cell: (r) => actions(r.property) }]}
      rowKey={(r) => r.property.id}
      onRowClick={(r) => navigate(`/properties/${r.property.id}`, { state: fromProperties })}
      caption="Properties"
    />
  );
}
