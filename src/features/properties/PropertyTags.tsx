import { Badge } from "@/components/atoms";
import { cn } from "@/lib/cn";
import { propertyTags } from "@/features/properties/facts";
import { useBuildingTypes } from "@/features/properties/hooks";
import type { Property } from "@/types/property";

/** Up to 3 small tags: property type, building type, bedrooms. `onPhoto` gives them a solid background. */
export function PropertyTags({ property, onPhoto }: { property: Property; onPhoto?: boolean }) {
  const types = useBuildingTypes();
  return propertyTags(property, types.data).map((tag) => (
    <Badge key={tag} tone="neutral" dot={false} className={cn(onPhoto && "bg-surface-1")}>
      {tag}
    </Badge>
  ));
}
