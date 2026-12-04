import { Building, CalendarClock, FileBadge, Hash, Mail, MapPin, Phone, ShieldCheck, User, Wallet, Wrench } from "lucide-react";
import { Caption } from "@/components/atoms";
import { IconTile, IconTileGrid, SectionCard } from "@/components/molecules";
import { formatDate, formatTimestampDate } from "@/lib/format";
import { ContactActions } from "@/features/shared/ContactActions";
import { NotProvided, NotSet } from "@/features/shared/Missing";
import { InsuranceBadge } from "@/features/vendors/VendorParts";
import { rateText } from "@/features/vendors/vendorText";
import type { Vendor } from "@/types/vendor";

const filled = (value: string | null | undefined) => (value?.trim() ? value : null);

/**
 * The vendor page's Overview: SectionCards of IconTiles. Contact (contact name, phone, email with ContactActions; "Not
 * provided" when missing), Work (trade, service area, rate, license number), Insurance (provider, policy number, expires on;
 * the status badge top right), Notes (soft box, none when empty), then the muted "Added {date} by {name}" line.
 */
export function VendorOverview({ vendor: v, tradeLabel }: { vendor: Vendor; tradeLabel: string }) {
  const phone = filled(v.phone);
  const email = filled(v.email);
  const notes = filled(v.notes);
  const rate = rateText(v);
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <SectionCard title="Contact" subtitle="Who to call and how">
        <IconTileGrid>
          <IconTile icon={<User strokeWidth={1.5} />} label="Contact name" value={filled(v.contactName) ?? <NotProvided />} />
          <IconTile
            icon={<Phone strokeWidth={1.5} />}
            label="Phone"
            value={phone ?? <NotProvided />}
            action={phone ? <ContactActions name={v.name} phone={phone} email={null} /> : undefined}
          />
          <IconTile
            icon={<Mail strokeWidth={1.5} />}
            label="Email"
            value={email ?? <NotProvided />}
            action={email ? <ContactActions name={v.name} phone={null} email={email} /> : undefined}
            className="sm:col-span-2"
          />
        </IconTileGrid>
      </SectionCard>

      <SectionCard title="Work" subtitle="What they do, where and for how much">
        <IconTileGrid>
          <IconTile icon={<Wrench strokeWidth={1.5} />} label="Trade" value={tradeLabel} />
          <IconTile icon={<MapPin strokeWidth={1.5} />} label="Service area" value={filled(v.serviceArea) ?? <NotSet />} />
          <IconTile icon={<Wallet strokeWidth={1.5} />} label="Rate" value={rate ? <span className="tabular">{rate}</span> : <NotSet />} />
          <IconTile icon={<FileBadge strokeWidth={1.5} />} label="License number" value={filled(v.licenseNumber) ?? <NotSet />} />
        </IconTileGrid>
      </SectionCard>

      <SectionCard title="Insurance" subtitle="Their policy and when it ends" action={<InsuranceBadge vendor={v} />}>
        <IconTileGrid>
          <IconTile icon={<Building strokeWidth={1.5} />} label="Provider" value={filled(v.insuranceProvider) ?? <NotSet />} />
          <IconTile icon={<Hash strokeWidth={1.5} />} label="Policy number" value={filled(v.insurancePolicyNumber) ?? <NotSet />} />
          <IconTile
            icon={v.insuranceExpiresOn ? <CalendarClock strokeWidth={1.5} /> : <ShieldCheck strokeWidth={1.5} />}
            label="Expires on"
            value={v.insuranceExpiresOn ? formatDate(v.insuranceExpiresOn) : <NotSet />}
          />
        </IconTileGrid>
      </SectionCard>

      {notes && (
        <SectionCard title="Notes">
          <div className="rounded-control bg-surface-2 p-4 break-words whitespace-pre-line text-text-primary">{notes}</div>
        </SectionCard>
      )}

      <Caption className="block wrap-anywhere xl:col-span-2">
        Added {formatTimestampDate(v.createdAt)} by {v.createdBy.name}
      </Caption>
    </div>
  );
}
