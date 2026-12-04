import { useLayoutEffect, useRef, useState } from "react";
import { Select } from "@/components/atoms";
import { SegmentedControl } from "@/components/molecules";
import { cn } from "@/lib/cn";
import type { StatusFilter } from "@/features/rent-roll/stats";

/** Tighter segments than the default, so the row fits beside search and Property more often. */
const COMPACT = "[&>button]:gap-1.5 [&>button]:px-2.5";

interface Props {
  value: StatusFilter;
  onChange: (value: StatusFilter) => void;
  /** Label and count per status, in order (Upcoming only when it has rows or is picked). */
  segments: { value: StatusFilter; label: string; count: number }[];
  className?: string;
}

/**
 * The Month view's desktop status filter, in the toolbar's spare width right after Property (so the toolbar stays one line).
 * The segments (All / Paid / … with counts) when they fit; otherwise a "Rent status" dropdown with the counts in its options
 * ("Overdue (2)"). An invisible copy of the segments is measured (scrollWidth: its full width even when clipped) against the
 * space left, so the choice follows the window, the side menu and the counts. Phones use the segments in the Filters sheet.
 */
export function MonthStatusFilter({ value, onChange, segments, className }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const probe = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(true);

  useLayoutEffect(() => {
    const el = box.current;
    const copy = probe.current?.firstElementChild as HTMLElement | null | undefined;
    if (!el || !copy) return;
    const check = () => setFits(copy.scrollWidth <= el.clientWidth);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    ro.observe(copy);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={box} className={cn("relative min-w-0 flex-1", className)}>
      <div ref={probe} className="pointer-events-none invisible absolute left-0 top-0 w-max" aria-hidden inert>
        <SegmentedControl aria-label="Rent status" value={value} onChange={() => {}} segments={segments} className={COMPACT} />
      </div>
      {fits ? (
        <SegmentedControl<StatusFilter> aria-label="Rent status" value={value} onChange={onChange} segments={segments} className={COMPACT} />
      ) : (
        <div className="w-52">
          <Select aria-label="Rent status" value={value} onChange={(e) => onChange(e.target.value as StatusFilter)}>
            {segments.map((s) => (
              <option key={s.value} value={s.value}>
                {s.value === "all" ? "All statuses" : s.label}
                {` (${s.count})`}
              </option>
            ))}
          </Select>
        </div>
      )}
    </div>
  );
}
