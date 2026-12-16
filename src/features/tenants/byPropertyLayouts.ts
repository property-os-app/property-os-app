import type { ComponentType, ReactNode } from "react";
import { useSearchParams } from "react-router";
import { useStoredView } from "@/lib/useStoredView";
import { ByPropertyDesign1 } from "@/features/tenants/ByPropertyDesign1";
import { ByPropertyDesign2 } from "@/features/tenants/ByPropertyDesign2";
import type { PropertyRow } from "@/features/properties/PropertyCard";
import type { Property } from "@/types/property";

/** What every design gets for one property. The panel around it and the units (`children`) are the same in all of them. */
export interface ByPropertyLayoutProps {
  row: PropertyRow;
  /** Owner: current value, gain and purchase price. */
  showMoney: boolean;
  onEditProperty?: (property: Property) => void;
  /** The property's units with their tenants, already divided. */
  children: ReactNode;
}

interface ByPropertyLayout {
  /** Used in ?layout= and as the saved value. */
  id: string;
  label: string;
  Layout: ComponentType<ByPropertyLayoutProps>;
}

/**
 * The designs to compare (temporary). Add one: write its component and add a line here. Remove one: delete both.
 * The first is the default. With one line left, the switch hides by itself.
 */
export const byPropertyLayouts: ByPropertyLayout[] = [
  { id: "1", label: "Design 1", Layout: ByPropertyDesign1 },
  { id: "2", label: "Design 2", Layout: ByPropertyDesign2 },
];

const IDS = byPropertyLayouts.map((l) => l.id);

/** A valid ?layout= wins, else the saved design, else the first. */
export function byPropertyLayoutOf(param: string | null, saved: string): ByPropertyLayout {
  const find = (id: string | null) => byPropertyLayouts.find((l) => l.id === id);
  return find(param) ?? find(saved) ?? byPropertyLayouts[0];
}

/** The current design and its setter: saved in localStorage (`propertyos.tenants.layout`) and written to ?layout=. */
export function useByPropertyLayout() {
  const [saved, setSaved] = useStoredView<string>("propertyos.tenants.layout", IDS, IDS[0]);
  const [params, setParams] = useSearchParams();
  const setLayout = (id: string) => {
    setSaved(id);
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        out.set("layout", id);
        return out;
      },
      { replace: true, preventScrollReset: true },
    );
  };
  return [byPropertyLayoutOf(params.get("layout"), saved), setLayout] as const;
}
