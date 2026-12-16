import * as React from "react";
import { Count } from "@/components/atoms/Badge";
import { cn } from "@/lib/cn";

export interface Segment<V extends string> {
  value: V;
  label: React.ReactNode;
  count?: number;
  icon?: React.ReactNode;
}

export interface SegmentedControlProps<V extends string> {
  value: V;
  onChange: (value: V) => void;
  segments: Segment<V>[];
  "aria-label": string;
  /** The selected segment in green (tint, border, bold), like `Tabs`: for a page's main view switch. */
  accent?: boolean;
  className?: string;
}

/** Status filtering (Paid, Partial, Late...) and view switching. Shows a count per segment. Scrolls sideways inside itself when too wide. */
export function SegmentedControl<V extends string>({ value, onChange, segments, accent, className, ...props }: SegmentedControlProps<V>) {
  return (
    <div role="group" aria-label={props["aria-label"]} className={cn("inline-flex max-w-full gap-0.5 overflow-x-auto rounded-control border border-border-subtle bg-surface-2 p-1", className)}>
      {segments.map((s) => {
        const on = s.value === value;
        return (
          <button
            key={s.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(s.value)}
            className={cn(
              "inline-flex h-8 shrink-0 items-center gap-2 whitespace-nowrap rounded-badge px-3 text-small font-semibold transition-colors duration-fast focus-visible:focus-ring",
              accent && "border",
              !on && "text-text-secondary hover:text-text-primary",
              !on && accent && "border-transparent",
              on && (accent ? "border-success bg-success-soft font-bold text-text-primary" : "bg-surface-3 text-text-primary"),
            )}
          >
            {s.icon}
            {s.label}
            {s.count !== undefined && <Count>{s.count}</Count>}
          </button>
        );
      })}
    </div>
  );
}

export interface TabItem<V extends string> {
  value: V;
  label: React.ReactNode;
  count?: number;
  countTone?: "neutral" | "danger";
}

export interface TabsProps<V extends string> {
  value: V;
  onChange: (value: V) => void;
  tabs: TabItem<V>[];
  className?: string;
}

/**
 * Tabs that look like buttons (40px, border, light fill; the selected one has the green tint, a green border and bold text).
 * They wrap to a second line when too wide. Left / Right (or Up / Down), Home and End move the selection; Tab reaches the selected tab only.
 */
export function Tabs<V extends string>({ value, onChange, tabs, className }: TabsProps<V>) {
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
    let next: number;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") next = (index + 1) % tabs.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = (index - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    else return;
    e.preventDefault();
    e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="tab"]')[next]?.focus();
    if (tabs[next].value !== value) onChange(tabs[next].value);
  };
  return (
    <div role="tablist" className={cn("flex max-w-full flex-wrap gap-2", className)}>
      {tabs.map((t, i) => {
        const on = t.value === value;
        return (
          <button
            key={t.value}
            role="tab"
            type="button"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(t.value)}
            onKeyDown={(e) => onKeyDown(e, i)}
            className={cn(
              "inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-control border px-4 text-body transition-colors duration-fast focus-visible:focus-ring",
              on
                ? "border-success bg-success-soft font-bold text-text-primary"
                : "border-border-strong bg-surface-2 font-semibold text-text-secondary hover:bg-surface-3 hover:text-text-primary",
            )}
          >
            {t.label}
            {t.count !== undefined && <Count tone={t.countTone}>{t.count}</Count>}
          </button>
        );
      })}
    </div>
  );
}

export interface FilterChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
  count?: number;
  countTone?: "neutral" | "danger";
  onRemove?: () => void;
}

/** Filter chip; active filters are removable. */
export function FilterChip({ active, count, countTone, onRemove, className, children, ...props }: FilterChipProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-pill border bg-surface-2 py-1 pl-2.5 pr-2.5 text-small",
        active ? "border-success text-text-primary" : "border-border-strong text-text-secondary",
        className,
      )}
    >
      <button type="button" className="inline-flex items-center gap-1.5 focus-visible:focus-ring" {...props}>
        {children}
        {count !== undefined && <Count tone={countTone}>{count}</Count>}
      </button>
      {active && onRemove && (
        <button type="button" onClick={onRemove} aria-label="Remove filter" className="rounded-full p-0.5 hover:bg-surface-3">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
      )}
    </span>
  );
}
