# src/features/tenants

Tenants: the directory page (/tenants) with By property (the default) / Cards / Table views, the tenant page (/tenants/:id), the add / edit modal and delete. GET /tenants returns every tenant for both roles (on purpose); lease data comes from GET /leases, which is scoped, so a manager sees "No lease" for tenants without a lease on an assigned property. The Property select is the sidebar scope.

Co-tenant rule: only the main tenant (`isPrimary` in the API) shows money. A co-tenant is reference only: no balance, rent status, rent, red strip or End lease, anywhere. Use `row.paying`, never `row.current`, for money.

## keys.ts
- `tenantKeys`: `all`, `list`, `detail(id)`.

## hooks.ts
- `useTenants()`: GET /tenants (all tenants, newest first). Search and filters run on the client.
- `useTenant(id)`: GET /tenants/:id (with `idNumber` and `createdBy`; 404 = not found).
- `useCreateTenant()`: POST /tenants; refetches the tenants (the answer has no `createdBy`).
- `useUpdateTenant()`: PATCH /tenants/:id; refetches tenants (list and detail) and leases (they embed name and email).
- `useDeleteTenant()`: DELETE /tenants/:id (owner, or a manager with `tenants.delete`); 409 while the tenant is on any lease.

## stats.ts
- `isCoTenant(lease, tenantId)`: on the lease, but not its main tenant.
- `TenantRow`: a tenant, the visible leases they are on, their `current` lease and whether they are a `coTenant` on it. `paying`: the leases its money comes from (every ACTIVE lease as main tenant, else the current one; [] for a co-tenant). `balanceCents(row)`: their total. `rentLease(row)`: the one with the worst rent status.
- `currentLease(leases, tenantId)`: the ACTIVE one (one where they are the main tenant first, then the soonest end), else the newest DRAFT, else the ENDED / TERMINATED one that ended last (`leaseEndDate`); a cancelled one only when there is nothing else.
- `buildTenantRows(tenants, leases)`: rows sorted balance highest first (co-tenants and no lease last), then name.
- `LeaseFilter`, `matchesLeaseFilter(row, filter)`: All / Active (includes expiring) / Expiring / Draft / Ended (+ terminated) / No lease.
- `hasBalance(row)`: owes on any of their `paying` leases. `TenantFilters`, `matchesTenantFilters(row, filters)`: the list's filters.
- `RentStatus`, `rentStatus(lease)`: overdue / today / ok for an ACTIVE lease (UTC today, backend rule); null otherwise.
- `unitLine(lease)`: "Unit 4B, Maple Court". `coTenantUnitLine(lease)`: the same plus " · Ended" / "Draft" / "Cancelled" when not active, or "No lease".
- `tenantSearchText(row)`: name, email, phone, unit number, property name. A missing email or phone is null (never matches).
- `preferredContactText(tenant)`: "Email", or "Email (no email on file)".
- KPIs: `movedInThisQuarter` (valid "YYYY-MM-DD" move-in dates in the current local quarter), `activeLeaseCount`, `outstanding` (main tenants who owe on any paying lease + the total owed, each lease once, credits ignored), `recentMoveOuts` (ended in the last 30 days, `leaseEndDate`; old (history-only) and cancelled leases don't count). Tests: `stats.test.ts` (`currentLease`, `recentMoveOuts`, co-tenants without money).

## form.ts
- `tenantSchema`, `tenantDefaults`, `TenantFormInput`, `TenantFormOutput`, `TENANT_FIELDS`: the tenant form (only the name is required). `isEmailOrEmpty`, `EMAIL_MESSAGE`: the optional email check (also the new tenants of Add old lease).
- `tenantCreateBody(v)`: POST body, optional fields only when filled. `tenantChanges(v, tenant)`: PATCH body, changed fields only, null when cleared.
- `form.test.ts`: optional email and phone, clearing sends null.
- `origin.test.ts`: the tenant page's crumb from each origin (list, lease, unit, pasted link) and `tenantFromLease`.

## byProperty.ts
- `buildTenantsByProperty(rows, units, properties, scope, today?)`: the By property data. Properties A→Z, units in natural order, a `Household` (main tenant, co-tenants, `startsOn` when not started) per ACTIVE lease, and `noUnit` (on no ACTIVE lease). A renewal of the same people shows once.
- `filterTenantsByProperty(data, { search, matches, filtering })`: a match on anyone keeps the whole household; vacant units hide while a filter is on.
- `unitFacts(group)`: "2 beds · 1 bath · 850 sq ft · Rent $2,850.00" (the lease's rent, else "Listed rent"), only what is set. Types: `Household`, `UnitGroup`, `PropertyGroup`, `TenantsByPropertyData`, `ByPropertyFilter`. Tests: `byProperty.test.ts` (also `viewParam.ts`).

## viewParam.ts
- `TenantsView`, `tenantsViewOf(param, saved)`, `tenantsViewParams(prev, next)`, `useSavedTenantsView()`: a valid ?view= (property, cards, table), else the last chosen view (localStorage `propertyos.tenants.view`), else `DEFAULT_TENANTS_VIEW` (By property); switching writes ?view= and keeps the search, filters and sort.

## TenantsViewSwitch.tsx
- `TenantsViewSwitch`: By property | Cards | Table in the page header (phones: By property | Cards), selected in green (`SegmentedControl accent`).

## TenantsByProperty.tsx
- `TenantsByProperty({ scope?, search?, filters?, onClearFilters? })`: the By property view, self-contained (its own data, states, Edit and Delete) so it can move to another page. The "Design 1 | Design 2" switch, then a panel (`bg-surface-2`, border) per property: the chosen design with the property's card and units, then a panel "No current unit". Links pass `from: "tenants"`. No sort or paging.

## byPropertyLayouts.ts (temporary, to compare designs)
- `byPropertyLayouts`: the list of designs (id, label, component). Add a design: one component + one line here; remove one: delete both. With one left the switch hides.
- `byPropertyLayoutOf(param, saved)`, `useByPropertyLayout()`: a valid ?layout=, else the saved one (localStorage `propertyos.tenants.layout`), else the first. `ByPropertyLayoutProps`: what a design gets (property row, money flag, edit, the units as `children`).

## ByPropertyDesign1.tsx, ByPropertyDesign2.tsx
- `ByPropertyDesign1`: the compact `PropertyCard` on the left from 1280px (else on top), units next to it.
- `ByPropertyDesign2`: the full `PropertyCard` across the panel with a 200px photo banner (160px on phones; no banner without a photo), units below.

## ByPropertyUnits.tsx
- `ByPropertyUnits({ units, onEdit, onDelete })`: the units with dividers: heading (name, status badge when not occupied, `unitFacts`; opens the unit), then the main tenant card with the smaller co-tenant cards (only as tall as their content). Columns follow its own width. `CardActions`: the tenant cards' Edit / Delete.

## CoTenantCard.tsx
- `CoTenantCard`: the small co-tenant card: "Co-tenant" tag, unit, email, phone, kebab.

## TenantListCard.tsx
- `TenantListCard`: a tenant as a phone card (Cards and By property); a co-tenant gets the `CoTenantCard`.

## TenantParts.tsx
- `TenantMenu`, `TenantMenuProps`: the kebab (Edit / Delete by role), or nothing.
- `TenantLeaseBadge`: current lease badge or neutral "No lease".
- `RentStatusBadge`: "Overdue" / "Due today" / "Up to date", or Dash.
- `BalanceValue({ row })`: the total of the row's `paying` leases, with "on 3 leases" under it for several; bold when owed, danger only when overdue (`rentStatus`), "Due Nov 1" under a balance not due yet (`notDueCaption`); "$0.00" in success, "Credit $X" when negative, Dash without a lease.

## TenantsPage.tsx
- `TenantsPage`: /tenants. PageHeader with "Add tenant", 4 KPIs, toolbar (search, Property = scope, Lease status, "Has balance" chip, then at the right a compact "Sort: ..." select in Cards view), `TenantsViewSwitch` in the header (?view= in the URL, else the last chosen view from `useSavedTenantsView`), all states, modals and delete dialog. A row or card opens the tenant page with `from: "tenants"` (Back returns with the filters and search). Search, filters, sort and page live in the URL (`useClientTable` `inUrl`): `?q=&lease=&balance=&sort=&page=`. Phones (under md): the list cards or By property (no Table; the saved choice is kept), search plus a "Filters" sheet with Property (all pages), Lease status, Has balance and Sort by; the count and "Clear filters" leave the app-wide property alone. Tenants aren't tied to properties, so the page shows even with no properties. KPIs show a Dash when loading failed.

## TenantCard.tsx
- `TenantCard`: compact card that is a real link to the tenant page (`from: "tenants"`; Ctrl / middle click opens a new tab; the kebab and contact links sit on top) (avatar, name, unit line, kebab; email and phone as `ContactLink`s; Lease / Rent status / Balance). In a grid it spans two rows (subgrid), so cards in a row are equally tall and their Lease / Rent status / Balance rows line up. The kebab and the contact links / copy buttons never open the card. Red left strip when the current lease is overdue (`rentStatus`). A co-tenant gets the `CoTenantCard`. `TenantCardSkeleton`: its loading shape. Without one: "Email not provided" / "Phone not provided".

## TenantsTable.tsx
- `TenantsTable`: the Table view (Tenant, Phone, Unit, Lease / rent (the lease badge and the rent status stacked in one column), Balance; Tenant and Balance sortable; kebab with Edit / Delete when allowed). Email (under the name) and Phone are `ContactLink`s (tap to email / call, copy) that don't trigger the row click. Row click calls `onOpen`. On phones a `CardList` of the same rows: avatar, name, unit line, lease badge, Rent status / Phone (`ContactLink`), Balance, the email (`ContactLink`) on its own line at the bottom, same kebab; the card is a button that opens the drawer. Red strip (cards and table rows, `DataTable rowStrip`) when the current lease is overdue (`rentStatus`). A missing phone shows "Not provided", a missing email "Email not provided". Phone cards are real links to the tenant page (`from: "tenants"`); table rows open it on click.

A co-tenant row has a "Co-tenant" tag and no rent status, balance or strip; the phone cards are `TenantListCard`s.

## origin.ts
- `byPropertyCrumb`: where Back goes from a property or unit page opened in By property; the one place to change if the view moves.
- `TenantOrigin`, `TenantPageState`: the router state of every link into /tenants/:id (`from` "tenants", "lease" with `{ id, number }`, "unit" with `{ id, name }`).
- `tenantParent(state)`: the first crumb (Tenants, "Lease LSE-…", "Unit 4B, Maple Court", or another tenant's name with `from: "tenant"`), the Sidebar item and whether Back goes back in history (only when opened from inside the app). `tenantFromLease(tenantId, lease)`: the path and state for a link from a lease page.

## TenantPage.tsx
- `TenantPage`: /tenants/:id (replaces the tenant drawer). One line on top (`BackBreadcrumb`, the ✕ and Esc do what the arrow does): "[←] {Parent} › {name} [✕]" from `tenantParent`. Header card: avatar, name, type · email · phone, the lease badge (`TenantLeaseBadge`) and rent badge (`RentStatusBadge`, ACTIVE lease only), "Delete tenant" (`tenant.delete`, `TenantDeleteDialog`, then back like the arrow), "End lease" ("Cancel lease" before it starts; ACTIVE lease and `lease.edit`, as on the lease page: opens that lease's `LeaseEndModal`; ending refreshes the leases, so the tiles, Current lease and Leases tab update) and Edit tenant (`tenant.edit`, `TenantFormModal`); Rent / Balance ("Credit $X" from that lease's ledger `summary.credit` (value `balanceValueText`, colour `balanceTone`: green at $0 or a credit, orange when owed but not overdue, red when overdue)) / Lease ends tiles from the current ACTIVE lease (`currentLease`; "None · No active lease" without one). On a co-tenant's page "Co-tenant on LSE-… · Main tenant: {name}" (a link) replaces the tiles, with no rent badge, no End lease and no ledger call. Tabs in ?tab= (`useTabParam`): Overview (lg: Current lease, then the lease's `TermCard` (read-only) and `LeaseholdersCard` (this tenant marked "This tenant", co-tenants open with `from: "tenant"`) when there is an active lease, Contact, Personal on the left; Notes and the "Added by" line on the right when there are notes), Leases (`TenantLeasesTab`, "Add lease" with `lease.create`) and Documents (`DocumentsPanel`, upload and delete with `tenant.edit`; hidden after a 404, when a manager may not see this tenant's documents). Leases opened here pass `from: "tenant"`, so their Back returns to this page. "Tenant not found" on 404, InlineError with Retry on other errors, a skeleton while loading. Sets the page title to the name.

## TenantOverview.tsx
- `TenantCurrentLease({ lease, leaseState, credit, coTenant?, onEnd? })`: "Current lease" card (unit, lease number and period, badge, "End lease" with `onEnd`, Open lease) with Rent / Balance (`balanceTone`, as on the page tile) / Lease ends tiles; only Lease ends with `coTenant`.
- `TenantContactCard({ tenant, onEdit })`: Email and Phone (`ContactActions`; "Not provided" when missing), Preferred contact, Address; "Edit tenant" with `onEdit`.
- `TenantPersonalCard({ tenant })`: Full name, Tenant type, ID / passport number (shown only here), Move-in date ("Not provided" when missing).
- `TenantNotesCard({ notes })`: the notes in a soft box; nothing when empty. `AddedByLine({ tenant })`: muted "Added by {email} ({role}) on {date}" that wraps.

## TenantLeasesTab.tsx
- `TenantLeasesTab({ tenantId, query, leaseState, onAddLease })`: GET /leases?tenantId= (old leases included): lease, unit, period, rent (a dash where they are a co-tenant), status, Main tenant / Co-tenant; cards on phones; a row opens the lease with `leaseState`.

## TenantFormModal.tsx
- `TenantFormModal`: add / edit modal (react-hook-form + zod, ../property-os-api/docs/frontend-handoff/rules.md Tenants). Trims text, keeps the move-in date as "YYYY-MM-DD", PATCH sends only changed fields (null when ID number, address, move-in date or notes are cleared), 409 duplicate email under Email, "Discard changes?" on close. Edit mode loads GET /tenants/:id first. Optional `onSaved(tenant)` runs after a save (the lease wizard selects the new tenant). Mount it only while open. Email and phone are optional; rules and bodies are in `form.ts`.

## TenantDeleteDialog.tsx
- `TenantDeleteDialog`: ConfirmDialog for DELETE /tenants/:id with busy state and the backend's 409 inside; toast and `onDeleted` on success.

The desktop Cards view uses the design system `CardGrid` (equal-width columns; long text never widens a card).
