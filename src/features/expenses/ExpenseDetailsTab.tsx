import { Link } from "react-router";
import { Building2, CalendarDays, Clock, CreditCard, DoorOpen, FileText, Hash, Receipt, ReceiptText, ScrollText, Tag, Truck, User, Wallet, Wrench } from "lucide-react";
import { Small } from "@/components/atoms";
import { IconTile, IconTileGrid, SectionCard } from "@/components/molecules";
import { formatDate, formatTimestampDate } from "@/lib/format";
import { paymentMethodLabel, unitLabel } from "@/lib/labels";
import { catalogLabel } from "@/features/expenses/catalog";
import { ExpenseDocumentTile } from "@/features/expenses/ExpenseDocumentTile";
import { ExpenseTaxBadge, UnpaidBadge } from "@/features/expenses/ExpenseParts";
import { PORTFOLIO_WIDE } from "@/features/expenses/expenseText";
import { hoursRateLine } from "@/features/expenses/hoursRate";
import { useWorkTypes } from "@/features/expenses/hooks";
import { textLink } from "@/features/shared/linkClass";
import { NotSet } from "@/features/shared/Missing";
import { vendorPath, type VendorPageState } from "@/features/vendors/origin";
import type { Expense } from "@/types/expense";

/**
 * The Details tab: SectionCards of IconTiles. Expense (date, category, type, recorded by), Work (work type, hours × rate),
 * Payment (method, reference, paid on, payment slips), Links (property, unit, vendor, ticket, as links; invoices), then the notes.
 * `onShowDocuments` opens the Documents tab ("+N more in Documents").
 */
export function ExpenseDetailsTab({ expense: e, onShowDocuments }: { expense: Expense; onShowDocuments: () => void }) {
  const workTypes = useWorkTypes();
  const line = e.hours && e.hourlyRate ? hoursRateLine(e.hours, e.hourlyRate) : null;
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <SectionCard title="Expense" subtitle="What it was and how it counts">
        <IconTileGrid>
          <IconTile icon={<CalendarDays strokeWidth={1.5} />} label="Date" value={formatDate(e.date)} />
          <IconTile icon={<Tag strokeWidth={1.5} />} label="Category" value={e.categoryLabel} />
          <IconTile icon={<Receipt strokeWidth={1.5} />} label="Type" value={e.typeLabel} badge={<ExpenseTaxBadge expense={e} />} />
          <IconTile icon={<User strokeWidth={1.5} />} label="Recorded by" value={e.createdBy.name} note={formatTimestampDate(e.createdAt)} />
        </IconTileGrid>
      </SectionCard>

      <SectionCard title="Work" subtitle="The job and the time it took">
        <IconTileGrid>
          <IconTile icon={<Wrench strokeWidth={1.5} />} label="Work type" value={e.workType ? catalogLabel(workTypes.data, e.workType) : <NotSet />} />
          <IconTile icon={<Clock strokeWidth={1.5} />} label="Hours × rate" value={line ? <span className="tabular">{line}</span> : <NotSet />} />
        </IconTileGrid>
      </SectionCard>

      <SectionCard title="Payment" subtitle="How and when it was paid">
        <IconTileGrid>
          <IconTile icon={<CreditCard strokeWidth={1.5} />} label="Payment method" value={e.paymentMethod ? paymentMethodLabel(e.paymentMethod) : <NotSet />} />
          <IconTile icon={<Hash strokeWidth={1.5} />} label="Reference" value={e.reference ? e.reference : <NotSet />} />
          <IconTile icon={<Wallet strokeWidth={1.5} />} label="Paid on" value={e.paidOn ? formatDate(e.paidOn) : <UnpaidBadge expense={e} />} />
          <ExpenseDocumentTile expense={e} category="PAYMENT_PROOF" icon={<ReceiptText strokeWidth={1.5} />} onShowDocuments={onShowDocuments} />
        </IconTileGrid>
      </SectionCard>

      <SectionCard title="Links" subtitle={e.maintenanceTicket ? "Property and unit follow the ticket" : "Where it was spent and who did it"}>
        <IconTileGrid>
          <IconTile
            icon={<Building2 strokeWidth={1.5} />}
            label="Property"
            value={
              e.property ? (
                <Link to={`/properties/${encodeURIComponent(e.property.id)}`} className={textLink}>
                  {e.property.name}
                </Link>
              ) : (
                PORTFOLIO_WIDE
              )
            }
          />
          <IconTile
            icon={<DoorOpen strokeWidth={1.5} />}
            label="Unit"
            value={
              e.unit ? (
                <Link to={`/units/${encodeURIComponent(e.unit.id)}`} className={textLink}>
                  {unitLabel(e.unit.unitNumber)}
                </Link>
              ) : (
                <NotSet />
              )
            }
          />
          <IconTile
            icon={<Truck strokeWidth={1.5} />}
            label="Vendor"
            value={
              e.vendor ? (
                <Link to={vendorPath(e.vendor.id)} state={{ from: "expense", expense: { id: e.id, number: e.expenseNumber } } satisfies VendorPageState} className={textLink}>
                  {e.vendor.name}
                </Link>
              ) : (
                <NotSet />
              )
            }
          />
          <IconTile
            icon={<Wrench strokeWidth={1.5} />}
            label="Maintenance ticket"
            value={
              e.maintenanceTicket ? (
                <Link to={`/maintenance?ticket=${encodeURIComponent(e.maintenanceTicket.id)}`} className={textLink}>
                  Ticket #{e.maintenanceTicket.ticketNumber}
                </Link>
              ) : (
                <NotSet />
              )
            }
            note={e.maintenanceTicket?.title}
          />
          <ExpenseDocumentTile expense={e} category="INVOICE" icon={<ScrollText strokeWidth={1.5} />} onShowDocuments={onShowDocuments} className="sm:col-span-2" />
        </IconTileGrid>
      </SectionCard>

      {e.notes?.trim() && (
        <SectionCard title="Notes" className="xl:col-span-2">
          <div className="flex items-start gap-3">
            <FileText size={16} strokeWidth={1.5} className="mt-0.5 shrink-0 text-text-muted" />
            <Small className="whitespace-pre-line text-text-primary">{e.notes}</Small>
          </div>
        </SectionCard>
      )}
    </div>
  );
}
