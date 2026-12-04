import { useMemo } from "react";
import { catalogLabel } from "@/features/expenses/catalog";
import { useExpenseCategories, useExpenseTypes, useWorkTypes } from "@/features/expenses/hooks";
import { useProperties } from "@/features/properties/hooks";
import { useUnits } from "@/features/units/hooks";
import { useVendors } from "@/features/vendors/hooks";
import { unitLabel } from "@/lib/labels";
import type { AuditLookup } from "@/features/settings/auditText";

/** Names for the ids and keys in audit entries, from the lists (archived categories and types too). Missing ones fall back in auditValueText. */
export function useAuditLookup(): AuditLookup {
  const categories = useExpenseCategories({ includeArchived: true });
  const types = useExpenseTypes({ includeArchived: true });
  const workTypes = useWorkTypes();
  const properties = useProperties();
  const units = useUnits();
  const vendors = useVendors();
  return useMemo<AuditLookup>(() => {
    const found = (label: string, key: string) => (label === key ? undefined : label);
    return {
      category: (k) => found(catalogLabel(categories.data, k), k),
      type: (k) => found(catalogLabel(types.data, k), k),
      workType: (k) => found(catalogLabel(workTypes.data, k), k),
      property: (id) => properties.data?.find((p) => p.id === id)?.name,
      unit: (id) => {
        const u = units.data?.find((x) => x.id === id);
        return u ? unitLabel(u.unitNumber) : undefined;
      },
      vendor: (id) => vendors.data?.find((v) => v.id === id)?.name,
    };
  }, [categories.data, types.data, workTypes.data, properties.data, units.data, vendors.data]);
}
