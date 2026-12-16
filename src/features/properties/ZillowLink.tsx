import { ExternalLink } from "lucide-react";
import { LinkButton } from "@/components/atoms";
import { cn } from "@/lib/cn";
import type { Property } from "@/types/property";

/** "Open on Zillow" in a new tab, or only its icon (cards and rows). Nothing without an https link. */
export function ZillowLink({ property, iconOnly, className }: { property: Pick<Property, "name" | "zillowUrl">; iconOnly?: boolean; className?: string }) {
  // The backend only saves https links; checked again because this ends up in an href.
  if (!property.zillowUrl?.startsWith("https://")) return null;
  const common = { href: property.zillowUrl, target: "_blank", rel: "noopener noreferrer", size: "sm", icon: <ExternalLink size={16} strokeWidth={1.5} /> } as const;
  if (iconOnly) {
    return (
      <LinkButton
        {...common}
        variant="ghost"
        iconOnly
        aria-label={`Open ${property.name} on Zillow (new tab)`}
        title="Open on Zillow"
        onClick={(e) => e.stopPropagation()}
        className={cn("max-md:size-11", className)}
      />
    );
  }
  return (
    <LinkButton {...common} className={cn("max-md:h-11", className)}>
      Open on Zillow<span className="sr-only"> (new tab)</span>
    </LinkButton>
  );
}
