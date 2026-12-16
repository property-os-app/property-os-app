import { Eye, Pencil } from "lucide-react";
import { KebabMenu, type MenuItem } from "@/components/molecules";
import { ZillowLink } from "@/features/properties/ZillowLink";
import type { Property } from "@/types/property";

export interface PropertyRowActionsProps {
  property: Property;
  onView: (property: Property) => void;
  /** Left out when the user can't edit properties. */
  onEdit?: (property: Property) => void;
}

/** The actions of a property card or row: the Zillow icon (when set) and the ⋮ with View and Edit property. Delete is only on the property page. */
export function PropertyRowActions({ property, onView, onEdit }: PropertyRowActionsProps) {
  const items: MenuItem[] = [{ label: "View property", icon: <Eye strokeWidth={1.5} />, onSelect: () => onView(property) }];
  if (onEdit) items.push({ label: "Edit property", icon: <Pencil strokeWidth={1.5} />, onSelect: () => onEdit(property) });
  return (
    <span className="inline-flex shrink-0 items-center gap-1">
      <ZillowLink property={property} iconOnly />
      <KebabMenu label={`Actions for ${property.name}`} items={items} />
    </span>
  );
}
