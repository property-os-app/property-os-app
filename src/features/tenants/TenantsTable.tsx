import { useMemo } from "react";
import { Avatar, Caption, Dash, Small, Tag } from "@/components/atoms";
import { CardList, DataTable, type Column, type DataTableProps } from "@/components/organisms";
import { cn } from "@/lib/cn";
import { useIsMobile } from "@/lib/useIsMobile";
import { ContactLink } from "@/features/shared/ContactLink";
import { NotProvided } from "@/features/shared/Missing";
import { BalanceValue, RentStatusBadge, TenantLeaseBadge, TenantMenu } from "@/features/tenants/TenantParts";
import { TenantListCard } from "@/features/tenants/TenantListCard";
import { rentLease, rentStatus, type TenantRow } from "@/features/tenants/stats";
import { unitLabel } from "@/lib/labels";

type Props = Pick<DataTableProps<TenantRow>, "rows" | "state" | "sort" | "onSortChange" | "empty" | "error" | "footer"> & {
  onOpen: (row: TenantRow) => void;
  /** Omit to hide the Edit item (role can't edit). */
  onEdit?: (row: TenantRow) => void;
  /** Omit to hide the Delete item (role can't delete). */
  onDelete?: (row: TenantRow) => void;
};

/**
 * The Table view of the tenants directory (from md up); on phones the same rows as cards. Row or card opens the
 * tenant page; Tenant and Balance sort. A co-tenant has a "Co-tenant" tag and no rent status, balance or red strip.
 */
export function TenantsTable({ onOpen, onEdit, onDelete, ...props }: Props) {
  const isMobile = useIsMobile();

  const columns = useMemo<Column<TenantRow>[]>(() => {
    const cols: Column<TenantRow>[] = [
      {
        key: "tenant",
        header: "Tenant",
        sortable: true,
        cell: ({ tenant, coTenant }) => (
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={tenant.fullName} size={24} />
            <div className="min-w-0">
              {/* With the tag, as wide as the email line at most, so a long name never pushes the table past 1280. */}
              <div className={cn("flex min-w-0 items-center gap-2", coTenant && "max-w-64")}>
                <span className="truncate font-semibold" title={tenant.fullName}>
                  {tenant.fullName}
                </span>
                {coTenant && <Tag className="shrink-0">Co-tenant</Tag>}
              </div>
              <Caption className="block max-w-64 truncate">
                <ContactLink kind="email" value={tenant.email} empty={<NotProvided what="Email" />} />
              </Caption>
            </div>
          </div>
        ),
      },
      { key: "phone", header: "Phone", cell: ({ tenant }) => (
          <Small>
            <ContactLink kind="phone" value={tenant.phone} empty={<NotProvided />} />
          </Small>
        ),
      },
      {
        key: "unit",
        header: "Unit",
        cell: ({ current }) =>
          current ? (
            <div className="min-w-0">
              <div>{unitLabel(current.unit.unitNumber)}</div>
              <Caption className="block truncate">{current.unit.property.name}</Caption>
            </div>
          ) : (
            <Dash />
          ),
      },
      // Lease and rent status stacked in one column, so the table fits at 1280.
      {
        key: "status",
        header: "Lease / rent",
        cell: (row) => (
          <span className="flex flex-col items-start gap-1 py-2">
            <TenantLeaseBadge lease={row.current} />
            {!row.coTenant && <RentStatusBadge lease={rentLease(row)} />}
          </span>
        ),
      },
      { key: "balance", header: "Balance", align: "right", sortable: true, cell: (row) => <BalanceValue row={row} /> },
    ];
    if (onEdit || onDelete) {
      cols.push({
        key: "actions",
        header: <span className="sr-only">Actions</span>,
        width: 56,
        cell: (row) => <TenantMenu row={row} onEdit={onEdit} onDelete={onDelete} />,
      });
    }
    return cols;
  }, [onEdit, onDelete]);

  if (isMobile) {
    return (
      <CardList
        rows={props.rows}
        state={props.state}
        empty={props.empty}
        error={props.error}
        footer={props.footer}
        rowKey={(r) => r.tenant.id}
        caption="Tenants"
        renderCard={(row) => <TenantListCard row={row} onEdit={onEdit} onDelete={onDelete} />}
      />
    );
  }

  // Same strip as the phone cards: behind on rent only (the Rent status column says "Overdue").
  return (
    <DataTable {...props} columns={columns} rowKey={(r) => r.tenant.id} onRowClick={onOpen} rowStrip={(row) => rentStatus(rentLease(row)) === "overdue"} caption="Tenants" />
  );
}
