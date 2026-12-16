import { Badge } from "@/components/atoms";
import { cn } from "@/lib/cn";
import { gainInfo } from "@/features/properties/gainInfo";

const arrows = { up: "▲ ", down: "▼ ", flat: "" };

export interface GainProps {
  change: string | null;
  percent: string | null;
  /** A soft chip instead of plain text. */
  chip?: boolean;
  className?: string;
}

/** "▲ $14,500.00 (3.5%)" in green, "▼ $8,000.00 (2.1%)" in red, "No change" in grey, nothing when unknown. Screen readers hear "Up" or "Down". */
export function Gain({ change, percent, chip, className }: GainProps) {
  const gain = gainInfo(change, percent);
  if (!gain) return null;
  const content = (
    <>
      <span aria-hidden>
        {arrows[gain.direction]}
        {gain.text}
      </span>
      <span className="sr-only">{gain.spoken}</span>
    </>
  );
  if (chip) {
    return (
      <Badge dot={false} tone={gain.direction === "up" ? "success" : gain.direction === "down" ? "danger" : "neutral"} className={cn("relative tabular", className)}>
        {content}
      </Badge>
    );
  }
  return (
    <span
      className={cn(
        "relative tabular font-semibold",
        gain.direction === "up" && "text-success",
        gain.direction === "down" && "text-danger",
        gain.direction === "flat" && "text-text-secondary",
        className,
      )}
    >
      {content}
    </span>
  );
}
