import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiFetch } from "@/lib/api";
import { leaseKeys } from "@/features/leases/keys";
import { propertyKeys } from "@/features/properties/keys";
import { unitKeys } from "@/features/units/keys";
import type { Unit, UnitCreateBody, UnitUpdateBody } from "@/types/unit";

/** GET /units (?propertyId=): OWNER sees all, PROPERTY_MANAGER only assigned. Unknown propertyId gives []. */
export function useUnits(params: { propertyId?: string } = {}) {
  return useQuery({
    queryKey: unitKeys.list(params),
    queryFn: ({ signal }) => apiFetch<Unit[]>("/units", { query: { propertyId: params.propertyId }, signal }),
  });
}

/** GET /units/:id: one unit (the yearly Rent Roll opens the Unit drawer from a vacant row, which only has part of the unit). */
export function useUnit(id: string) {
  return useQuery({
    queryKey: unitKeys.detail(id),
    queryFn: ({ signal }) => apiFetch<Unit>(`/units/${encodeURIComponent(id)}`, { signal }),
  });
}

/**
 * POST /units. Adds the new unit to the cached lists right away (so the next "Add unit" in a chain
 * already sees it for the duplicate check), then refreshes them and the properties (they embed unitCount).
 */
export function useCreateUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UnitCreateBody) => apiFetch<Unit>("/units", { method: "POST", body }),
    onSuccess: (unit) => {
      for (const [key, list] of qc.getQueriesData<Unit[]>({ queryKey: unitKeys.lists })) {
        const params = (key[2] ?? {}) as { propertyId?: string };
        if (list && (!params.propertyId || params.propertyId === unit.propertyId)) qc.setQueryData(key, [...list, unit]);
      }
      void qc.invalidateQueries({ queryKey: unitKeys.all });
      void qc.invalidateQueries({ queryKey: propertyKeys.all });
    },
  });
}

/** PATCH /units/:id. Refreshes units, leases (they embed the unit number) and properties (they embed occupiedUnitCount). */
export function useUpdateUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: UnitUpdateBody }) =>
      apiFetch<Unit>(`/units/${encodeURIComponent(id)}`, { method: "PATCH", body }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: unitKeys.all });
      void qc.invalidateQueries({ queryKey: leaseKeys.all });
      void qc.invalidateQueries({ queryKey: propertyKeys.all });
    },
  });
}

/** DELETE /units/:id (OWNER, or a manager with units.delete). 409 while the unit has any lease (even DRAFT) or maintenance tickets; the message says which. Refreshes units, and properties (they embed unitCount). */
export function useDeleteUnit() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => apiFetch<Unit>(`/units/${encodeURIComponent(id)}`, { method: "DELETE" }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: unitKeys.all });
      void qc.invalidateQueries({ queryKey: propertyKeys.all });
    },
  });
}
