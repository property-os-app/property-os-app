import { Eye, Pencil, Trash2 } from "lucide-react";
import { KebabMenu, type MenuItem } from "@/components/molecules";
import { unitLabel } from "@/lib/labels";
import type { Unit } from "@/types/unit";

export interface UnitRowMenuProps {
  unit: Pick<Unit, "unitNumber">;
  /** Omit a handler to hide its item (role can't do it). */
  onView?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

/** The ⋮ menu of a unit row or card (Units page and the property's Units tab): View, Edit and Delete unit. Nothing when no item is allowed. */
export function UnitRowMenu({ unit, onView, onEdit, onDelete }: UnitRowMenuProps) {
  const items: MenuItem[] = [];
  if (onView) items.push({ label: "View unit", icon: <Eye strokeWidth={1.5} />, onSelect: onView });
  if (onEdit) items.push({ label: "Edit unit", icon: <Pencil strokeWidth={1.5} />, onSelect: onEdit });
  if (onDelete) items.push({ label: "Delete unit", icon: <Trash2 strokeWidth={1.5} />, destructive: true, onSelect: onDelete });
  return items.length > 0 ? <KebabMenu label={`Actions for ${unitLabel(unit.unitNumber)}`} items={items} /> : null;
}
