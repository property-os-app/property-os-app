# src/features/vendors

Vendors: the /vendors directory (Cards / Table views, KPIs, filters), the /vendors/:id page, the add / edit modal, archive and delete. GET /vendors is not scoped: Owner and every manager see all vendors; every write needs `vendors.manage` (`can(me, "vendor.manage")`, on by default). API: ../property-os-api/docs/frontend-handoff/API.md ("Vendors").

## keys.ts
- `vendorKeys`: `all`, `list`, `detail(id)`, `trades` (outside `all`).

## hooks.ts
- `useVendors()`: GET /vendors?includeArchived=true, once; the page searches and filters on the client.
- `useVendor(id, placeholder?)`: GET /vendors/:id (404 = not found).
- `vendorExpenseQuery(vendorId, page?)`, `VENDOR_EXPENSES_PAGE_SIZE` (10): the vendor's GET /expenses query (all time, voided included); the page's Expenses tile and tab share page 1.
- `useVendorTrades()`: GET /vendors/trades, kept 1 hour. `useTradeLabel()`: key → label (the key until loaded).
- `useCreateVendor()`, `useUpdateVendor()`, `useArchiveVendor()` (`{ id, archive }`), `useDeleteVendor()`: the writes. Each refreshes the vendor list; updates and archive also refresh expenses and tickets (they embed the vendor's name and trade). Ticket writes refresh vendors (rating, jobs, active).

## vendorText.ts
- `rateText(v)`: "$110.00 / hour", or null without a rate.
- `tradeLine(tradeLabel, v)`: "Plumbing · Downtown".
- `insuranceText(v, today?)`: "Expired Sep 15" / "Expires Oct 29" / "Valid to Mar 2027" / "No insurance on file", from the backend's `insuranceStatus` (never computed here); the year is added when it isn't this year.

## vendorStats.ts
- `vendorKpis(vendors)`: active vendors only: `total`, `trades`, `expiring`, `expired`, `none`, `activeJobs` (sum of `activeTickets`), `vendorsWithJobs`, `averageRating`, `ratingCount`. `VendorKpis`.
- `averageRating(vendors)`: every rating averaged (each vendor's `rating` weighted by `ratingCount`), 1 decimal, null when none.
- `maybeDeletable(v)`: no expense, no resolved or active ticket (cancelled tickets aren't counted on the vendor, so the server may still answer 409).
- `serviceAreas(vendors)`: the Service area filter options (once each ignoring case, A→Z).
- `VendorFilters`, `initialVendorFilters`, `matchesVendorFilters(v, f)`: trade, insurance, area (ignoring case), show inactive.
- `vendorSearchText(v, tradeLabel)`: name, contact name, trade label (the same fields as the server search).

## form.ts
- `vendorSchema`, `VendorFormInput`, `VendorFormOutput`, `VendorField`, `VENDOR_FIELDS`: rules.md "Vendors" (trimmed text ≤ 200, notes ≤ 2,000, valid email, rate amount and unit both or neither).
- `vendorDefaults(v?)`, `createVendorBody(values)` (empty fields left out), `vendorChanges(values, vendor)` (only changes, null when cleared; a rate change sends both parts).
- `vendorErrorField(message)`: "A vendor named … already exists" (also the archived one) → Name; others by their leading field name.

## VendorParts.tsx
- `VendorActions`: Edit / Archive / Unarchive / Delete handlers (omitted without vendors.manage).
- `InsuranceBadge`: `StatusBadge domain="insurance"` with `insuranceText`. `InactiveBadge`: "Inactive" for archived vendors.
- `VendorMenu`: the kebab; Delete only while `maybeDeletable`.

## VendorsPage.tsx
- `VendorsPage`: /vendors. PageHeader with "Add vendor", 4 KPIs (Total vendors + trades, Active jobs "across N vendors", Average rating "from N ratings", Insurance expiring + expired with the no-insurance count in the note; active vendors, not the filters), toolbar (search, Trade, Insurance, Service area, Show inactive, Clear all, then Sort in Cards view and the Cards / Table `ViewToggle`, saved with `useListView("vendors", "cards")`). Search, filters, sort and page in the URL (`useClientTable` `inUrl`): `?q=&trade=&insurance=&area=&show=&sort=&page=`. A row or card opens `/vendors/<id>` with `from: "vendors"`, so Back returns to this exact list. An old `?vendor=<id>` link redirects to `/vendors/<id>` (replace). Phones: search plus the "Filters" sheet. Unarchive runs from the kebab with a toast. All states.

## VendorCard.tsx
- `VendorCard`: Cards view card (3 per row from xl): avatar, name, "Trade · area", rate, kebab; contact name, phone and email (`ContactLink`); License and the insurance badge; Rating ("★ 4.7 (3)"), Jobs, Active. Archived ones muted. `VendorCardSkeleton`: its loading shape.

## VendorsTable.tsx
- `VendorsTable`: Table view (Vendor with "contact · phone" under it, Trade with the service area under it, Rate ("per hour" under it), Insurance, Rating · Jobs (rating with "n jobs · n active" under it; the header sorts by Rating or Jobs, `MergedSortHeader`), Expenses (only from 1440px, `wideOnly`; the vendor page shows it too); Vendor, Rating, Jobs and Expenses sort; kebab). On phones a `CardList` of `ListCard`s (insurance badge, Rate, Phone, Rating, email).

## VendorPage.tsx
- `VendorPage`: /vendors/:id, built like the tenant and expense pages. `BackBreadcrumb` "[←] Vendors › {name} [✕]" (crumb from `origin.ts`; ✕ and Esc go back). Header card: avatar, name, "Trade · area", insurance and Inactive badges; with vendors.manage "Delete vendor" (unused only), "Archive vendor" (confirm) or "Unarchive vendor" (toast), "Edit vendor" (same modals as before; Delete then goes back). Tiles: Rate, Jobs (resolved, active in the note), Rating (out of 5, rating count), Expenses (count and "$X approved" from the list's `totals.approvedAmount`; a manager's are their properties' only). Tabs in `?tab=`: Overview (`VendorOverview`), Tickets (count = active), Expenses (count). 404: "Vendor not found" with "Back to Vendors"; other errors: Retry.

## VendorOverview.tsx
- `VendorOverview({ vendor, tradeLabel })`: SectionCards of IconTiles: Contact (contact name, phone and email with `ContactActions`; "Not provided" when missing), Work (trade, service area, rate, license number), Insurance (provider, policy number, expires on; the badge top right), Notes (soft box, hidden when empty), then the muted "Added {date} by {name}".

## VendorExpensesTab.tsx
- `VendorExpensesTab({ vendor })`: GET /expenses?vendorId= (voided included, newest first, 10 per page; a manager sees only their properties'). A row opens `/expenses/<id>` with `from: "vendor"`, so its Back returns to `/vendors/<id>?tab=expenses`.

## origin.ts
- `VendorOrigin`, `VendorPageState`: router state from every link into the page (`vendors`; `expense` with `{ id, number }`; `ticket` with `{ id, number }`).
- `vendorParent(state)`: the first crumb (Vendors; "EXP-2026-0028" → `/expenses/<id>`; "Ticket #1025" → `/maintenance?ticket=…`), the Sidebar item, and whether Back goes back in history. `vendorPath(id, tab?)`: `/vendors/<id>` (`?tab=` optional).

## VendorFormModal.tsx
- `VendorFormModal({ vendor?, onSaved?, onClose })`: add / edit modal (name, trade, contact, area, phone, email, rate + per, license, insurance provider, policy number, expiry, notes). Backend messages under their field (name clash under Name) or at the top. "Discard changes?" on close.

## VendorConfirms.tsx
- `ArchiveVendorDialog({ vendor, onClose })`: "Archive {name}?" (not pickable on new expenses; existing ones keep it).
- `DeleteVendorDialog({ vendor, onClose, onDeleted? })`: "Delete {name}?" with the backend's 409 inside.

## Tests (`npm test`)
- `vendorText.test.ts`: rate text (each unit, both or neither), insurance badge text (4 statuses, year when not this year, trusts the backend status).
- `vendorStats.test.ts`: KPIs (active only, empty), service areas, filters (inactive, trade, insurance, area ignoring case).
- `origin.test.ts`: the crumb and Back for each origin, the fallback, the paths.

The desktop Cards view uses the design system `CardGrid` (equal-width columns; long text never widens a card).

## VendorTicketsTab.tsx
- `VendorTicketsTab({ vendor })`: GET /maintenance-tickets?vendorId= (cancelled included, newest first, 10 per page; a manager sees only their properties'): #, ticket + location, status, rating stars, created. A row goes to `/maintenance?ticket=…` (state `from: "vendor"`), where the ticket drawer opens; browser Back returns to the vendor page.
