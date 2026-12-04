import { Calendar, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/atoms";
import { SegmentedControl } from "@/components/molecules";
import { cn } from "@/lib/cn";
import { useIsMobile } from "@/lib/useIsMobile";

export type PeriodUnit = "month" | "year";

export interface PeriodPickerProps {
  /** "November 2026", "2026" or a custom range. */
  label: string;
  /** "month" or "year": used in the arrows' names and the button's tooltip. */
  unit: PeriodUnit;
  isCurrent: boolean;
  onPrev: () => void;
  onNext: () => void;
  onCurrent: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  /** Tooltip of the middle button instead of "Back to the current {unit}". */
  currentTitle?: string;
}

/**
 * ‹ label › with the middle button back to the current period. The middle button has a fixed minimum width (fits
 * "September 2026"), so a month and a year take the same space and nothing moves when the view changes.
 * Used by the Rent Roll and Expenses headers.
 */
export function PeriodPicker({ label, unit, isCurrent, onPrev, onNext, onCurrent, prevDisabled, nextDisabled, currentTitle }: PeriodPickerProps) {
  const isMobile = useIsMobile();
  return (
    <div className={cn("flex items-center gap-1", isMobile && "w-full")}>
      <Button
        variant="ghost"
        iconOnly
        className={cn(isMobile && "size-11")}
        aria-label={`Previous ${unit}`}
        disabled={prevDisabled}
        icon={<ChevronLeft size={16} strokeWidth={1.5} />}
        onClick={onPrev}
      />
      <Button
        className={cn(isMobile ? "h-11 min-w-0 flex-1" : "min-w-44")}
        icon={<Calendar size={16} strokeWidth={1.5} />}
        title={currentTitle ?? (isCurrent ? undefined : `Back to the current ${unit}`)}
        onClick={onCurrent}
      >
        <span className="truncate">{label}</span>
      </Button>
      <Button
        variant="ghost"
        iconOnly
        className={cn(isMobile && "size-11")}
        aria-label={`Next ${unit}`}
        disabled={nextDisabled}
        icon={<ChevronRight size={16} strokeWidth={1.5} />}
        onClick={onNext}
      />
    </div>
  );
}

/** Month | Year switch (full width with 44px-friendly segments on phones). The caller decides what a switch does to the URL. */
export function PeriodUnitSwitch({ value, onChange, label }: { value: PeriodUnit; onChange: (next: PeriodUnit) => void; label: string }) {
  const isMobile = useIsMobile();
  return (
    <SegmentedControl<PeriodUnit>
      aria-label={label}
      value={value}
      onChange={(next) => {
        if (next !== value) onChange(next);
      }}
      segments={[
        { value: "month", label: "Month" },
        { value: "year", label: "Year" },
      ]}
      className={cn(isMobile && "w-full [&>button]:h-9 [&>button]:flex-1 [&>button]:justify-center")}
    />
  );
}
