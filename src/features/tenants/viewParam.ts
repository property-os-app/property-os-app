import { useStoredView } from "@/lib/useStoredView";

/** In the order of the switch; the first is the default. */
const VIEWS = ["property", "cards", "table"] as const;
export const DEFAULT_TENANTS_VIEW = VIEWS[0];

/** The tenants page's views. The last one chosen is saved; ?view= in the URL wins over it. */
export type TenantsView = (typeof VIEWS)[number];

/** The saved choice, like `useListView` (same localStorage key `propertyos.tenants.view`) plus By property, the default until someone chooses. */
export function useSavedTenantsView() {
  return useStoredView<TenantsView>("propertyos.tenants.view", VIEWS, DEFAULT_TENANTS_VIEW);
}

/** A valid ?view= wins; without one (the sidebar link) it is the saved view. */
export function tenantsViewOf(param: string | null, saved: TenantsView): TenantsView {
  return VIEWS.find((v) => v === param) ?? saved;
}

/** The URL after switching view: always names the view (so Back and links keep it), keeps the search, filters and sort, goes back to page 1; leaving By property drops its ?layout=. */
export function tenantsViewParams(prev: URLSearchParams, next: TenantsView): URLSearchParams {
  const out = new URLSearchParams(prev);
  out.delete("page");
  out.set("view", next);
  if (next !== "property") out.delete("layout"); // the By property design; it stays saved
  return out;
}
