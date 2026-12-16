import { Link } from "react-router";
import { Avatar } from "@/components/atoms";
import { ListCard } from "@/components/molecules";
import { ContactLink } from "@/features/shared/ContactLink";
import { NotProvided } from "@/features/shared/Missing";
import { CoTenantCard } from "@/features/tenants/CoTenantCard";
import { BalanceValue, RentStatusBadge, TenantLeaseBadge, TenantMenu, type TenantMenuProps } from "@/features/tenants/TenantParts";
import type { TenantPageState } from "@/features/tenants/origin";
import { rentLease, rentStatus, unitLine } from "@/features/tenants/stats";

/** A tenant as a phone card (Cards and By property views), a real link to the tenant page. A co-tenant gets the CoTenantCard. */
export function TenantListCard({ row, onEdit, onDelete }: TenantMenuProps) {
  if (row.coTenant) return <CoTenantCard row={row} onEdit={onEdit} onDelete={onDelete} />;
  const { tenant, current } = row;
  return (
    <ListCard
      href={`/tenants/${encodeURIComponent(tenant.id)}`}
      renderLink={(href, p) => <Link to={href} state={{ from: "tenants" } satisfies TenantPageState} {...p} />}
      openLabel={`Open ${tenant.fullName}`}
      leading={<Avatar name={tenant.fullName} size={32} />}
      title={tenant.fullName}
      subtitle={unitLine(current) ?? "No lease"}
      badge={<TenantLeaseBadge lease={current} />}
      amount={{ label: "Balance", value: <BalanceValue row={row} /> }}
      // The strip means one thing only: behind on rent (the Rent status fact says "Overdue").
      strip={rentStatus(rentLease(row)) === "overdue"}
      facts={[
        { label: "Rent status", value: <RentStatusBadge lease={rentLease(row)} /> },
        { label: "Phone", value: <ContactLink kind="phone" value={tenant.phone} empty={<NotProvided />} /> },
      ]}
      // Email on its own line: a third of the card would cut most addresses off.
      note={<ContactLink kind="email" value={tenant.email} empty={<NotProvided what="Email" />} />}
      actions={onEdit || onDelete ? <TenantMenu row={row} onEdit={onEdit} onDelete={onDelete} /> : undefined}
    />
  );
}
