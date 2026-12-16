import { Pencil, Plus } from "lucide-react";
import { Button, Caption, FitNumber, Num, Overline } from "@/components/atoms";
import { KeyValueList, SectionCard } from "@/components/molecules";
import { formatCurrency, formatDate } from "@/lib/format";
import { NotSet } from "@/features/shared/Missing";
import { Gain } from "@/features/properties/Gain";
import { ZillowLink } from "@/features/properties/ZillowLink";
import type { Property } from "@/types/property";

/** Owner only: current value with its date and gain, purchase price, closing date, and "Open on Zillow". `onEdit` opens Edit property at Value. */
export function PropertyValueCard({ property, onEdit }: { property: Property; onEdit: () => void }) {
  const { purchasePrice, purchaseDate, currentValue, currentValueAsOf } = property;
  const empty = purchasePrice === null && currentValue === null && purchaseDate === null;
  return (
    <SectionCard
      title="Value"
      action={
        <Button size="sm" className="max-md:h-11" icon={empty ? <Plus size={14} strokeWidth={1.5} /> : <Pencil size={14} strokeWidth={1.5} />} onClick={onEdit}>
          {empty ? "Add value" : "Edit value"}
        </Button>
      }
    >
      {empty ? (
        <Caption>No purchase price or current value yet.</Caption>
      ) : (
        <>
          <div className="flex min-w-0 flex-col gap-1">
            <Overline>Current value</Overline>
            {currentValue !== null ? (
              <Num className="text-h1 font-bold text-text-primary">
                <FitNumber>{formatCurrency(currentValue)}</FitNumber>
              </Num>
            ) : (
              <NotSet />
            )}
            {currentValueAsOf && <Caption>As of {formatDate(currentValueAsOf)}</Caption>}
            <Gain change={property.valueChange} percent={property.valueChangePercent} />
          </div>
          <div className="border-t border-border-subtle pt-4">
            <KeyValueList
              labelWidth={110}
              items={[
                { label: "Purchase price", value: purchasePrice !== null ? <Num>{formatCurrency(purchasePrice)}</Num> : <NotSet /> },
                { label: "Closing date", value: purchaseDate ? formatDate(purchaseDate) : <NotSet /> },
              ]}
            />
          </div>
        </>
      )}
      <ZillowLink property={property} className="w-full" />
    </SectionCard>
  );
}
