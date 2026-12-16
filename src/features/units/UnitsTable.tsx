import { Link } from "react-router";
import { useCallback, useMemo } from "react";
import { Caption, Dash, Num } from "@/components/atoms";
import { ListCard, StatusBadge } from "@/components/molecules";
import { CardList, DataTable, type Column, type DataTableProps } from "@/components/organisms";
import { formatCurrency, formatDate } from "@/lib/format";
import { unitBedsBaths, unitLabel } from "@/lib/labels";
import { useIsMobile } from "@/lib/useIsMobile";
import { primaryTenantName } from "@/features/properties/stats";
import { NotSet } from "@/features/shared/Missing";
import { floorAreaText, type UnitListRow } from "@/features/units/stats";
import type { UnitPageState } from "@/features/units/origin";
import { UnitRowMenu } from "@/features/units/UnitRowMenu";

type Props = Pick<DataTableProps<UnitListRow>, "rows" | "state" | "sort" | "onSortChange" | "empty" | "error" | "footer"> & {
  onOpen: (row: UnitListRow) => void;
  /** Desktop Cards view: the phone cards in a grid. Phones always get cards. */
  cards?: boolean;
  /** Omit to hide the Edit item (role can't edit). */
  onEdit?: (row: UnitListRow) => void;
  /** Omit to hide the Delete item (role can't delete). */
  onDelete?: (row: UnitListRow) => void;
};

/** Lease end date, amber when ending soon. */
function EndsText({ active }: { active: UnitListRow["active"] }) {
  return active?.endDate ? <span className={active.endingSoon ? "font-semibold text-warning" : undefined}>{formatDate(active.endDate)}</span> : <Dash />;
}

/** The Units list: a table from md up (or cards in a grid with `cards`), cards on phones. Row / card opens the unit page; the kebab has View unit, and Edit and Delete unit when allowed. */
export function UnitsTable({ cards, onOpen, onEdit, onDelete, ...props }: Props) {
  const isMobile = useIsMobile();
  const menu = useCallback(
    (r: UnitListRow) => (
      <UnitRowMenu unit={r.unit} onView={() => onOpen(r)} onEdit={onEdit && (() => onEdit(r))} onDelete={onDelete && (() => onDelete(r))} />
    ),
    [onOpen, onEdit, onDelete],
  );

  const columns = useMemo<Column<UnitListRow>[]>(() => {
    const cols: Column<UnitListRow>[] = [
      // Second lines (property, sq ft, lease end) keep the table inside 1280 without hiding anything.
      {
        key: "unit",
        header: "Unit",
        sortable: true,
        cell: (r) => (
          <div className="min-w-0">
            <div className="font-semibold">{unitLabel(r.unit.unitNumber)}</div>
            {r.propertyName && (
              <Caption className="block max-w-48 truncate" title={r.propertyName}>
                {r.propertyName}
              </Caption>
            )}
          </div>
        ),
      },
      {
        key: "layout",
        header: "Layout",
        cell: ({ unit }) => (
          <div>
            <div>{unitBedsBaths(unit.unitType, unit.bathrooms)}</div>
            {unit.floorArea !== null && <Caption className="block tabular">{floorAreaText(unit.floorArea)}</Caption>}
          </div>
        ),
      },
      { key: "listed", header: "Listed rent", align: "right", sortable: true, cell: ({ unit }) => (unit.monthlyRent === null ? <NotSet /> : formatCurrency(unit.monthlyRent)) },
      { key: "current", header: "Current rent", align: "right", sortable: true, cell: ({ active }) => (active ? formatCurrency(active.rent) : <Dash />) },
      {
        key: "tenant",
        header: "Tenant / lease ends",
        cell: ({ active }) =>
          active ? (
            <div className="min-w-0">
              <div className="max-w-48 truncate" title={primaryTenantName(active) ?? undefined}>
                {primaryTenantName(active) ?? <Dash />}
              </div>
              <Caption className="block">
                Ends <EndsText active={active} />
              </Caption>
            </div>
          ) : (
            <Dash />
          ),
      },
      { key: "status", header: "Status", cell: ({ unit }) => <StatusBadge domain="unit" status={unit.status} /> },
    ];
    cols.push({ key: "actions", header: <span className="sr-only">Actions</span>, width: 56, cell: menu });
    return cols;
  }, [menu]);

  if (isMobile || cards) {
    return (
      <CardList
        grid={!isMobile}
        rows={props.rows}
        state={props.state}
        empty={props.empty}
        error={props.error}
        footer={props.footer}
        rowKey={(r) => r.unit.id}
        caption="Units"
        renderCard={(r) => (
          <ListCard
            href={`/units/${encodeURIComponent(r.unit.id)}`}
            renderLink={(href, p) => <Link to={href} state={{ from: "units" } satisfies UnitPageState} {...p} />}
            openLabel={`Open ${unitLabel(r.unit.unitNumber)}${r.propertyName ? `, ${r.propertyName}` : ""}`}
            title={`${unitLabel(r.unit.unitNumber)}`}
            subtitle={[r.propertyName, unitBedsBaths(r.unit.unitType, r.unit.bathrooms)].filter(Boolean).join(" · ")}
            badge={<StatusBadge domain="unit" status={r.unit.status} />}
            amount={{ label: "Current rent", value: r.active ? formatCurrency(r.active.rent) : <Dash /> }}
            facts={[
              { label: "Tenant", value: primaryTenantName(r.active) ?? <Dash /> },
              { label: "Lease ends", value: <EndsText active={r.active} /> },
              { label: "Listed rent", value: r.unit.monthlyRent === null ? <NotSet /> : <Num>{formatCurrency(r.unit.monthlyRent)}</Num> },
            ]}
            actions={menu(r)}
          />
        )}
      />
    );
  }

  return <DataTable {...props} columns={columns} rowKey={(r) => r.unit.id} onRowClick={onOpen} caption="Units" />;
}
