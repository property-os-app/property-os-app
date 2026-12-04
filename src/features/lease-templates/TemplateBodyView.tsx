import { Fragment } from "react";
import { cn } from "@/lib/cn";
import { splitPageBreaks } from "@/features/lease-templates/markdown";

/**
 * A saved template text, read-only, as monospace text. Each {{ pageBreak }} line is drawn as a dashed "Page break" divider
 * (the PDF preview shows the real break). `className` sets the box's extra classes (e.g. a max height).
 */
export function TemplateBodyView({ body, className }: { body: string; className?: string }) {
  const parts = splitPageBreaks(body);
  return (
    <div className={cn("flex flex-col gap-3 rounded-control border border-border-subtle bg-surface-2 p-3", className)}>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && (
            <div role="separator" aria-label="Page break" className="flex items-center gap-3 text-caption font-semibold text-text-muted">
              <span aria-hidden className="h-0 flex-1 border-t border-dashed border-border-strong" />
              Page break
              <span aria-hidden className="h-0 flex-1 border-t border-dashed border-border-strong" />
            </div>
          )}
          {part && <pre className="m-0 whitespace-pre-wrap break-words font-mono text-small text-text-primary">{part}</pre>}
        </Fragment>
      ))}
    </div>
  );
}
