import { useState, type ReactNode } from "react";
import { Link, useLocation, useParams } from "react-router";
import { Archive, ArchiveRestore, Pencil, Trash2, Truck } from "lucide-react";
import { Avatar, Button, H1, Skeleton, Small } from "@/components/atoms";
import { Card, EmptyState, InlineError, Tabs, toast } from "@/components/molecules";
import { usePageNav, usePageTitle } from "@/app/pageTitle";
import { ApiError, errorText } from "@/lib/api";
import { formatCurrency } from "@/lib/format";
import { plural } from "@/lib/labels";
import { useAuth } from "@/features/auth/authContext";
import { can } from "@/features/auth/permissions";
import { useExpenses } from "@/features/expenses/hooks";
import { BackBreadcrumb, PageSkeleton, Tile } from "@/features/shared/DetailParts";
import { useGoBack, useTabParam } from "@/features/shared/detailNav";
import { textLink } from "@/features/shared/linkClass";
import { useArchiveVendor, useTradeLabel, useVendor, vendorExpenseQuery } from "@/features/vendors/hooks";
import { vendorParent, type VendorPageState } from "@/features/vendors/origin";
import { ArchiveVendorDialog, DeleteVendorDialog } from "@/features/vendors/VendorConfirms";
import { VendorExpensesTab } from "@/features/vendors/VendorExpensesTab";
import { VendorFormModal } from "@/features/vendors/VendorFormModal";
import { VendorOverview } from "@/features/vendors/VendorOverview";
import { InactiveBadge, InsuranceBadge } from "@/features/vendors/VendorParts";
import { maybeDeletable } from "@/features/vendors/vendorStats";
import { VendorTicketsTab } from "@/features/vendors/VendorTicketsTab";
import { rateText, tradeLine } from "@/features/vendors/vendorText";
import type { Vendor } from "@/types/vendor";

type Tab = "overview" | "tickets" | "expenses";
const TABS: Tab[] = ["overview", "tickets", "expenses"];

/** The parent crumb and Sidebar item from the router state (see `vendorParent`). */
function useParent() {
  const location = useLocation();
  return vendorParent(location.state as VendorPageState | null);
}

/** [←] Parent › Current [✕]: the arrow, the crumb, the ✕ and Esc go back to where the page was opened from. */
function PageTop({ current }: { current: ReactNode }) {
  const { parent, nav, backInHistory } = useParent();
  usePageNav(nav);
  return <BackBreadcrumb parent={parent} current={current} backInHistory={backInHistory} />;
}

/**
 * /vendors/:id: one vendor. Header card (avatar, name, trade · service area, insurance and Inactive badges, Delete / Archive or
 * Unarchive / Edit vendor with vendors.manage; Rate, Jobs, Rating and Expenses tiles) and Overview / Tickets / Expenses tabs kept
 * in ?tab=. 404: "Vendor not found".
 */
export function VendorPage() {
  const { id = "" } = useParams();
  const vendor = useVendor(id);
  usePageTitle(vendor.data?.name);

  if (vendor.error instanceof ApiError && vendor.error.status === 404) {
    return (
      <>
        <PageTop current="Not found" />
        <Card padding="none">
          <EmptyState
            icon={<Truck strokeWidth={1.5} />}
            title="Vendor not found"
            description="This vendor was deleted or doesn't exist."
            action={
              <Link to="/vendors" className={textLink}>
                Back to Vendors
              </Link>
            }
          />
        </Card>
      </>
    );
  }
  if (vendor.isError) {
    return (
      <>
        <PageTop current="Vendor" />
        <InlineError title="Couldn't load this vendor" description={errorText(vendor.error)} onRetry={() => void vendor.refetch()} />
      </>
    );
  }
  if (vendor.isPending) return <PageSkeleton top={<PageTop current={<Skeleton className="inline-block h-3 w-24" />} />} tiles={4} />;
  return <VendorDetailView key={vendor.data.id} vendor={vendor.data} />;
}

function VendorDetailView({ vendor: v }: { vendor: Vendor }) {
  const { me } = useAuth();
  const canManage = can(me!, "vendor.manage");
  const tradeLabel = useTradeLabel()(v.trade);
  const { parent, backInHistory } = useParent();
  const { goBack } = useGoBack(parent, backInHistory);
  const [tab, setTab] = useTabParam(TABS);
  const [editing, setEditing] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const archive = useArchiveVendor();
  // Page 1 of the Expenses tab (same cache): the count and the approved total, both in this user's scope.
  const expenses = useExpenses(vendorExpenseQuery(v.id));
  const isManager = me?.role === "PROPERTY_MANAGER";

  const unarchive = () =>
    archive.mutate(
      { id: v.id, archive: false },
      { onSuccess: (saved) => toast.success(`${saved.name} unarchived`), onError: (err) => toast.error(errorText(err)) },
    );
  const rate = rateText(v);
  const expenseCount = expenses.data?.totalItems;

  return (
    <>
      <PageTop current={v.name} />

      <Card padding="none">
        <div className="flex flex-col gap-5 p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <Avatar name={v.name} size={56} />
              <div className="flex min-w-0 flex-col gap-1">
                <H1 className="break-words">{v.name}</H1>
                <Small className="block wrap-anywhere">{tradeLine(tradeLabel, v)}</Small>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <InsuranceBadge vendor={v} />
                  <InactiveBadge vendor={v} />
                </div>
              </div>
            </div>
            {/* Phones: the buttons fill the width, two per row, 44px tall. */}
            {canManage && (
              <div className="flex flex-wrap items-center gap-2 max-md:[&>*]:h-11 max-md:[&>*]:min-w-[calc(50%-0.25rem)] max-md:[&>*]:flex-1 lg:shrink-0 lg:justify-end">
                {maybeDeletable(v) && (
                  <Button variant="ghost" icon={<Trash2 size={16} strokeWidth={1.5} />} onClick={() => setDeleting(true)}>
                    Delete vendor
                  </Button>
                )}
                {v.archivedAt ? (
                  <Button icon={<ArchiveRestore size={16} strokeWidth={1.5} />} onClick={unarchive} disabled={archive.isPending} aria-busy={archive.isPending || undefined}>
                    {archive.isPending ? "Unarchiving..." : "Unarchive vendor"}
                  </Button>
                ) : (
                  <Button icon={<Archive size={16} strokeWidth={1.5} />} onClick={() => setArchiving(true)}>
                    Archive vendor
                  </Button>
                )}
                <Button variant="primary" icon={<Pencil size={16} strokeWidth={1.5} />} onClick={() => setEditing(true)}>
                  Edit vendor
                </Button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Tile label="Rate" loading={false} value={rate ?? <span className="text-text-muted">Not set</span>} note={rate ? "Agreed rate" : "No rate on file"} />
            <Tile label="Jobs" loading={false} value={`${v.jobsCount} resolved`} note={plural(v.activeTickets, "active ticket")} />
            <Tile
              label="Rating"
              loading={false}
              value={v.rating !== null ? v.rating.toFixed(1) : <span className="text-text-muted">Not rated</span>}
              note={v.rating !== null ? `out of 5 · ${plural(v.ratingCount, "rating")}` : "No rated jobs yet"}
            />
            <Tile
              label="Expenses"
              loading={expenses.isPending}
              value={expenses.isError ? v.expenseCount : (expenseCount ?? v.expenseCount)}
              note={
                expenses.isError
                  ? "Couldn't load the total"
                  : `${formatCurrency(expenses.data?.totals.approvedAmount ?? "0")} approved${isManager ? " on your properties" : ""}`
              }
            />
          </div>
        </div>
        <div className="px-6">
          <Tabs<Tab>
            value={tab}
            onChange={setTab}
            className="border-b-0"
            tabs={[
              { value: "overview", label: "Overview" },
              { value: "tickets", label: "Tickets", count: v.activeTickets > 0 ? v.activeTickets : undefined },
              { value: "expenses", label: "Expenses", count: expenseCount ?? v.expenseCount },
            ]}
          />
        </div>
      </Card>

      {tab === "overview" ? <VendorOverview vendor={v} tradeLabel={tradeLabel} /> : tab === "tickets" ? <VendorTicketsTab vendor={v} /> : <VendorExpensesTab vendor={v} />}

      {editing && <VendorFormModal vendor={v} onClose={() => setEditing(false)} />}
      <ArchiveVendorDialog vendor={archiving ? v : null} onClose={() => setArchiving(false)} />
      <DeleteVendorDialog vendor={deleting ? v : null} onClose={() => setDeleting(false)} onDeleted={goBack} />
    </>
  );
}
