import { AlertTriangle } from "lucide-react";
import { Caption } from "@/components/atoms";
import { Card } from "@/components/molecules";
import { cn } from "@/lib/cn";
import type { LeaseWarning } from "@/types/lease";

/** A title for each known warning code; anything else gets a general one. */
const TITLES: Record<string, string> = { TOTAL_DEPOSIT_EXCEEDS_RENT: "Deposits above the New York cap" };

/** One amber, non-blocking note: a title and the text (the server's message as it is). */
export function WarningNote({ title, text, className }: { title: string; text: string; className?: string }) {
  return (
    <Card padding="compact" role="note" className={cn("flex items-start gap-3 border-warning/40 bg-warning-soft", className)}>
      <AlertTriangle size={18} strokeWidth={1.5} className="mt-0.5 shrink-0 text-warning" aria-hidden />
      <div className="min-w-0">
        <div className="font-semibold text-warning">{title}</div>
        <Caption className="text-text-primary">{text}</Caption>
      </div>
    </Card>
  );
}

/** The lease's `warnings` from the API, one amber note each (nothing when there are none). They never block a save. */
export function LeaseWarnings({ warnings, className }: { warnings: LeaseWarning[] | undefined; className?: string }) {
  if (!warnings || warnings.length === 0) return null;
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      {warnings.map((w, i) => (
        <WarningNote key={`${w.code}-${i}`} title={TITLES[w.code] ?? "Check this lease"} text={w.message} />
      ))}
    </div>
  );
}
