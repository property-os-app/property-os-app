import { useState } from "react";
import { CalendarRange, X } from "lucide-react";
import { Button, Input } from "@/components/atoms";
import { FormField } from "@/components/molecules";
import { Modal } from "@/components/organisms";
import { cn } from "@/lib/cn";
import { useIsMobile } from "@/lib/useIsMobile";
import {
  canShift,
  currentPeriod,
  isCurrentPeriod,
  periodLabel,
  periodRange,
  setCustom,
  shiftPeriod,
  shownKind,
  switchPeriod,
  type PeriodFilters,
} from "@/features/expenses/period";
import { PeriodPicker, PeriodUnitSwitch } from "@/features/shared/PeriodPicker";

export interface ExpensePeriodControlProps {
  filters: PeriodFilters;
  /** Writes the period's URL values (the page goes back to 1). */
  onChange: (next: Partial<PeriodFilters>) => void;
  /** Local "YYYY-MM-DD". */
  today: string;
}

/**
 * The Expenses period, built like the Rent Roll header: [Month | Year] [‹ 2026 ›] [Custom range] [✕].
 * Custom range opens From / To; then the middle button shows the range (a click edits it), the arrows are disabled and
 * ✕ goes back to the range's year. The ✕ keeps its space when hidden, so nothing moves. Phones: stacked, full width.
 */
export function ExpensePeriodControl({ filters, onChange, today }: ExpensePeriodControlProps) {
  const isMobile = useIsMobile();
  const [editing, setEditing] = useState(false);
  const kind = shownKind(filters);
  const custom = kind === "custom";
  const unit = kind === "month" ? "month" : "year";

  const switcher = <PeriodUnitSwitch label="Expenses period" value={unit} onChange={(to) => onChange(switchPeriod(filters, to, today))} />;
  const picker = (
    <PeriodPicker
      label={periodLabel(filters, today)}
      unit={unit}
      isCurrent={isCurrentPeriod(filters, today)}
      prevDisabled={!canShift(filters, -1, today)}
      nextDisabled={!canShift(filters, 1, today)}
      onPrev={() => onChange(shiftPeriod(filters, -1, today))}
      onNext={() => onChange(shiftPeriod(filters, 1, today))}
      onCurrent={() => (custom ? setEditing(true) : onChange(currentPeriod(filters)))}
      currentTitle={custom ? "Change the custom range" : undefined}
    />
  );
  const customButton = (
    <Button
      className={cn(isMobile && "h-11 flex-1")}
      icon={<CalendarRange size={16} strokeWidth={1.5} />}
      aria-pressed={custom}
      onClick={() => setEditing(true)}
    >
      Custom range
    </Button>
  );
  const clearButton = (
    <Button
      variant="ghost"
      iconOnly
      className={cn(isMobile && "size-11", !custom && "invisible")}
      aria-label="Clear the custom range"
      title="Clear the custom range"
      aria-hidden={!custom || undefined}
      tabIndex={custom ? undefined : -1}
      icon={<X size={16} strokeWidth={1.5} />}
      onClick={() => onChange(switchPeriod(filters, "year", today))}
    />
  );

  return (
    <>
      {isMobile ? (
        <div className="flex w-full flex-col gap-3">
          {switcher}
          {picker}
          <div className="flex items-center gap-1">
            {customButton}
            {custom && clearButton}
          </div>
        </div>
      ) : (
        <>
          {switcher}
          {picker}
          <div className="flex items-center gap-1">
            {customButton}
            {clearButton}
          </div>
        </>
      )}
      {editing && (
        <CustomRangeModal
          initial={periodRange(filters, today)}
          onApply={(range) => {
            onChange(setCustom(range));
            setEditing(false);
          }}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  );
}

/** From / To for a custom range, starting from the period shown. Both required; To on or after From. */
function CustomRangeModal({ initial, onApply, onClose }: { initial: { from: string; to: string }; onApply: (range: { from: string; to: string }) => void; onClose: () => void }) {
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [tried, setTried] = useState(false);
  const fromError = tried && !from ? "Choose a start date." : undefined;
  const toError = tried ? (!to ? "Choose an end date." : from && to < from ? "Choose a day on or after From." : undefined) : undefined;
  const apply = () => {
    setTried(true);
    if (from && to && to >= from) onApply({ from, to });
  };
  return (
    <Modal
      open
      mobile="sheet"
      onOpenChange={(open) => !open && onClose()}
      title="Custom range"
      description="Expenses dated from the first day to the last, both included."
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={apply}>
            Apply
          </Button>
        </>
      }
    >
      <form
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
      >
        <FormField label="From" htmlFor="expense-range-from" error={fromError}>
          <Input id="expense-range-from" type="date" value={from} max={to || undefined} invalid={!!fromError} onChange={(e) => setFrom(e.target.value)} />
        </FormField>
        <FormField label="To" htmlFor="expense-range-to" error={toError}>
          <Input id="expense-range-to" type="date" value={to} min={from || undefined} invalid={!!toError} onChange={(e) => setTo(e.target.value)} />
        </FormField>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}
