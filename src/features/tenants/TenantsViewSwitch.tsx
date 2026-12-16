import { Building2, LayoutGrid, List } from "lucide-react";
import { SegmentedControl } from "@/components/molecules";
import { cn } from "@/lib/cn";
import { useIsMobile } from "@/lib/useIsMobile";
import type { TenantsView } from "@/features/tenants/viewParam";

/** By property (the main view, green icon) | Cards | Table in the Tenants header. Phones: By property | Cards, full width (a saved Table choice shows cards there). */
export function TenantsViewSwitch({ value, onChange }: { value: TenantsView; onChange: (next: TenantsView) => void }) {
  const isMobile = useIsMobile();
  const shown = isMobile && value === "table" ? "cards" : value;
  return (
    <SegmentedControl<TenantsView>
      aria-label="Tenants view"
      value={shown}
      onChange={(next) => {
        if (next !== shown) onChange(next);
      }}
      accent
      segments={[
        { value: "property", label: "By property", icon: <Building2 size={16} strokeWidth={2} className="text-success" /> },
        { value: "cards", label: "Cards", icon: <LayoutGrid size={16} strokeWidth={1.5} /> },
        ...(isMobile ? [] : [{ value: "table" as const, label: "Table", icon: <List size={16} strokeWidth={1.5} /> }]),
      ]}
      className={cn(isMobile && "w-full [&>button]:h-9 [&>button]:flex-1 [&>button]:justify-center")}
    />
  );
}
