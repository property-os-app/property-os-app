import { Link } from "react-router";
import { Avatar, Small, Tag } from "@/components/atoms";
import { Card } from "@/components/molecules";
import { cn } from "@/lib/cn";
import { ContactLink } from "@/features/shared/ContactLink";
import { NotProvided } from "@/features/shared/Missing";
import { TenantMenu, type TenantMenuProps } from "@/features/tenants/TenantParts";
import type { TenantPageState } from "@/features/tenants/origin";
import { coTenantUnitLine } from "@/features/tenants/stats";

/**
 * A co-tenant, everywhere tenants show as cards (Cards view, phones, By property): smaller than the main tenant's card, with a
 * "Co-tenant" tag, unit, email, phone and the kebab. Reference only: never a balance, rent status or red strip.
 * A real link to the tenant page, like TenantCard.
 */
export function CoTenantCard({ row, onEdit, onDelete, className }: TenantMenuProps & { className?: string }) {
  const { tenant, current } = row;
  return (
    <Card padding="none" className={cn("relative flex flex-col gap-2 p-3 transition-colors duration-fast hover:border-border-strong", className)}>
      <Link
        to={`/tenants/${encodeURIComponent(tenant.id)}`}
        state={{ from: "tenants" } satisfies TenantPageState}
        aria-label={`Open ${tenant.fullName}`}
        className="absolute inset-0 rounded-card focus-visible:focus-ring"
      />
      <div className="pointer-events-none relative flex items-start gap-2.5">
        <Avatar name={tenant.fullName} size={32} />
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="truncate font-semibold text-text-primary" title={tenant.fullName}>
              {tenant.fullName}
            </span>
            <Tag className="shrink-0">Co-tenant</Tag>
          </div>
          <Small className="block truncate">{coTenantUnitLine(current)}</Small>
        </div>
        <span className="pointer-events-auto -my-1 -mr-1">
          <TenantMenu row={row} onEdit={onEdit} onDelete={onDelete} />
        </span>
      </div>
      <div className="pointer-events-none relative flex min-w-0 flex-col">
        <Small className="block truncate">
          <ContactLink kind="email" value={tenant.email} empty={<NotProvided what="Email" />} />
        </Small>
        <Small className="block truncate">
          <ContactLink kind="phone" value={tenant.phone} empty={<NotProvided what="Phone" />} />
        </Small>
      </div>
    </Card>
  );
}
