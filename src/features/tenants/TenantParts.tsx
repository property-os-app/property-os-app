import { Pencil, Trash2 } from "lucide-react";
import { Badge, Caption, Dash, Num } from "@/components/atoms";
import { KebabMenu, StatusBadge, type MenuItem } from "@/components/molecules";
import { cn } from "@/lib/cn";
import { centsToAmount, formatCurrency } from "@/lib/format";
import { LeaseBadge } from "@/features/leases/LeaseParts";
import { notDueCaption } from "@/features/leases/stats";
import { balanceCents, rentLease, rentStatus, type TenantRow } from "@/features/tenants/stats";
import type { Lease } from "@/types/lease";

export interface TenantMenuProps {
  row: TenantRow;
  /** Omit to hide the Edit item (role can't edit). */
  onEdit?: (row: TenantRow) => void;
  /** Omit to hide the Delete item (role can't delete). */
  onDelete?: (row: TenantRow) => void;
}

/** The kebab menu of a tenant card or row: Edit / Delete, or nothing when the role can do neither. */
export function TenantMenu({ row, onEdit, onDelete }: TenantMenuProps) {
  const items: MenuItem[] = [];
  if (onEdit) items.push({ label: "Edit", icon: <Pencil strokeWidth={1.5} />, onSelect: () => onEdit(row) });
  if (onDelete) items.push({ label: "Delete", icon: <Trash2 strokeWidth={1.5} />, destructive: true, onSelect: () => onDelete(row) });
  return items.length > 0 ? <KebabMenu label={`Actions for ${row.tenant.fullName}`} items={items} /> : null;
}

/** The current lease badge ("Expiring" when ending soon), or a neutral "No lease". */
export function TenantLeaseBadge({ lease }: { lease: Lease | undefined }) {
  return lease ? <LeaseBadge lease={lease} /> : <Badge tone="neutral">No lease</Badge>;
}

/** "Overdue" (danger), "Due today" (warning) or "Up to date" (success) for an ACTIVE lease; Dash otherwise. */
export function RentStatusBadge({ lease }: { lease: Lease | undefined }) {
  const status = rentStatus(lease);
  if (status === null) return <Dash />;
  if (status === "overdue") return <StatusBadge domain="rent" status="OVERDUE" />;
  if (status === "today") return <Badge tone="warning">Due today</Badge>;
  return <Badge tone="success">Up to date</Badge>;
}

/**
 * The row's balance (the total of its `paying` leases): bold when owed, danger only when overdue, success "$0.00" when
 * settled, "Credit $50.00" when negative; Dash without one (no lease, a co-tenant). Muted under it: "on 3 leases" when it is
 * a total, else "Due Nov 1" for a balance not due yet. A balance above $0 isn't late by itself.
 */
export function BalanceValue({ row, className }: { row: TenantRow; className?: string }) {
  const cents = balanceCents(row);
  if (cents === null) return <Dash />;
  const count = row.paying.length;
  const caption = count > 1 ? `on ${count} leases` : cents > 0 ? notDueCaption(row.paying[0]) : null;
  const overdue = rentStatus(rentLease(row)) === "overdue";
  const amount =
    cents < 0 ? (
      <Num className={className}>Credit {formatCurrency(centsToAmount(-cents))}</Num>
    ) : (
      <Num className={cn("font-semibold", cents === 0 ? "text-success" : overdue && "text-danger", className)}>{formatCurrency(centsToAmount(cents))}</Num>
    );
  if (!caption) return amount;
  return (
    <span className="inline-flex flex-col items-end">
      {amount}
      <Caption className="whitespace-nowrap">{caption}</Caption>
    </span>
  );
}
