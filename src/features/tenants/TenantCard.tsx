import type { ReactNode } from "react";
import { Link } from "react-router";
import { Avatar, Divider, Overline, Skeleton, Small } from "@/components/atoms";
import { Card } from "@/components/molecules";
import { ContactLink } from "@/features/shared/ContactLink";
import { NotProvided } from "@/features/shared/Missing";
import { CoTenantCard } from "@/features/tenants/CoTenantCard";
import { BalanceValue, RentStatusBadge, TenantLeaseBadge, TenantMenu, type TenantMenuProps } from "@/features/tenants/TenantParts";
import type { TenantPageState } from "@/features/tenants/origin";
import { rentLease, rentStatus, unitLine } from "@/features/tenants/stats";

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col items-start gap-1.5">
      <Overline>{label}</Overline>
      {children}
    </div>
  );
}

/**
 * Compact card for the Cards view: a real link to the tenant page (`from: "tenants"`; Ctrl / middle click opens a new tab).
 * The kebab and the email / phone links and copy buttons (ContactLink) sit on top of the link and keep working.
 * A co-tenant gets the smaller CoTenantCard (no money).
 * In a grid it takes two of the grid's rows (subgrid): the person on top, Lease / Rent status / Balance below, so cards next
 * to each other are equally tall and those rows line up, whatever is missing or wraps in one of them.
 * Red left strip: behind on rent only (the Rent status badge says "Overdue").
 */
export function TenantCard({ row, onEdit, onDelete }: TenantMenuProps) {
  if (row.coTenant) return <CoTenantCard row={row} onEdit={onEdit} onDelete={onDelete} className="row-span-2" />;
  const { tenant, current } = row;

  return (
    <Card padding="compact" className="relative row-span-2 grid grid-cols-1 grid-rows-subgrid gap-y-3 transition-colors duration-fast hover:border-border-strong">
      <Link
        to={`/tenants/${encodeURIComponent(tenant.id)}`}
        state={{ from: "tenants" } satisfies TenantPageState}
        aria-label={`Open ${tenant.fullName}`}
        className="absolute inset-0 rounded-card focus-visible:focus-ring"
      />
      {rentStatus(rentLease(row)) === "overdue" && <span aria-hidden className="pointer-events-none absolute -inset-y-px -left-px w-1 rounded-l-card bg-danger" />}
      <div className="flex min-w-0 flex-col gap-3">
        <div className="pointer-events-none relative flex items-start gap-3">
          <Avatar name={tenant.fullName} size={40} />
          <div className="min-w-0 flex-1">
            <div className="truncate font-bold text-text-primary">{tenant.fullName}</div>
            <Small className="block truncate">{unitLine(current) ?? "No lease"}</Small>
          </div>
          <span className="pointer-events-auto">
            <TenantMenu row={row} onEdit={onEdit} onDelete={onDelete} />
          </span>
        </div>

        <div className="pointer-events-none relative flex min-w-0 flex-col gap-0.5">
          <Small className="block truncate">
            <ContactLink kind="email" value={tenant.email} empty={<NotProvided what="Email" />} />
          </Small>
          <Small className="block truncate">
            <ContactLink kind="phone" value={tenant.phone} empty={<NotProvided what="Phone" />} />
          </Small>
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <Divider className="pointer-events-none relative" />

        <div className="pointer-events-none relative grid grid-cols-3 gap-3">
          <Stat label="Lease">
            <TenantLeaseBadge lease={current} />
          </Stat>
          <Stat label="Rent status">
            <RentStatusBadge lease={rentLease(row)} />
          </Stat>
          <Stat label="Balance">
            <BalanceValue row={row} />
          </Stat>
        </div>
      </div>
    </Card>
  );
}

/** Loading placeholder in the shape of a TenantCard. */
export function TenantCardSkeleton() {
  return (
    <Card padding="compact" className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <Skeleton className="size-10 rounded-full" />
        <div className="flex flex-1 flex-col gap-1.5">
          <Skeleton className="h-4 w-36" />
          <Skeleton className="h-3.5 w-48" />
        </div>
      </div>
      <Skeleton className="h-3.5 w-52" />
      <Skeleton className="h-3.5 w-32" />
      <Skeleton className="h-px" />
      <div className="grid grid-cols-3 gap-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-10" />
        ))}
      </div>
    </Card>
  );
}
