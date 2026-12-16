import * as React from "react";
import { Info } from "lucide-react";
import { cn } from "@/lib/cn";

export interface InfoHintProps {
  /** The explanation, one or two short sentences. */
  text: string;
  /** What it explains, for screen readers: "About gross yield". */
  label: string;
  className?: string;
}

/**
 * Small info icon whose explanation shows on hover, keyboard focus or tap (Esc, a tap elsewhere or leaving it closes it).
 * Same box as the chart tooltips. The box goes above the icon, aligned to its right edge.
 */
export function InfoHint({ text, label, className }: InfoHintProps) {
  const id = React.useId();
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const open = hovered || focused;
  const close = () => {
    setHovered(false);
    setFocused(false);
  };
  return (
    <span className={cn("relative inline-flex", className)} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <button
        type="button"
        aria-label={label}
        aria-describedby={id}
        // Safari doesn't focus a tapped button, so the tap opens it too.
        onClick={(e) => e.currentTarget.focus()}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && open) {
            e.stopPropagation();
            close();
          }
        }}
        // The padding makes the tap area 32px without moving the text around it.
        className="-m-2 cursor-help rounded-full p-2 text-text-secondary transition-colors duration-fast hover:text-text-primary focus-visible:focus-ring-tight"
      >
        <Info size={16} strokeWidth={1.5} aria-hidden />
      </button>
      <span
        id={id}
        role="tooltip"
        className={cn(
          "pointer-events-none absolute right-0 bottom-full z-10 mb-2 w-max max-w-56 rounded-control border border-border-subtle bg-overlay px-2.5 py-1.5 text-left text-caption text-text-primary shadow-overlay",
          !open && "hidden",
        )}
      >
        {text}
      </span>
    </span>
  );
}
