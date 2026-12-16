# src/features/properties

Properties: the list page (Cards / Table), the detail page, the add / edit modal and manager assignment. Properties ignore the sidebar property scope on purpose (only Units, Leases and Rent Roll use it).

## keys.ts
- `propertyKeys`: `all`, `list`, `buildingTypes` (outside the `all` prefix: it never changes), `detail(id)`, `managers(id)` (managers sit under the detail key).
- `managerKeys`: `all` (GET /managers, and the prefix of every manager query), `access(userId)` (GET /managers/:userId/access, used by Settings).

## hooks.ts
- `useProperties()`: GET /properties (OWNER all, manager assigned); each property has `unitCount`, `occupiedUnitCount` and `managers` ({ id, name }). Never sends `sort` / `order`: the list sorts in the browser. Also used by the scope picker.
- `useProperty(id)`: GET /properties/:id (404 = missing or not visible).
- `usePropertyManagers(id)`: GET /properties/:id/managers, with emails (only the Managers card uses it).
- `useManagers()`: GET /managers, only runs for OWNER.
- `useBuildingTypes()`: GET /properties/building-types, cached for the session.
- `useCreateProperty()`, `useUpdateProperty()`, `useDeleteProperty()`: POST / PATCH / DELETE; refresh the list, the detail and manager counts. Unit and lease saves refresh the properties too (`occupiedUnitCount`).
- `useAssignManager(propertyId)`, `useRemoveManager(propertyId)`: POST / DELETE managers; refresh that property (detail and its managers), the property list (managers are embedded) and the manager list.
- `usePropertyPhoto()`: `{ id, form }`: PUT /properties/:id/photo (multipart `photoForm`), or DELETE with `form: null`. Puts the returned property (new `photoUrl` or null) in the detail cache and refreshes the list.

## stats.ts
Numbers the frontend computes (money in integer cents). The API gives only `unitCount`; counts by status come from GET /units.
- `countUnits`, `unitCountsByProperty`, `emptyCounts`, `UnitCounts`: units per status.
- `occupancy(counts)`: OCCUPIED / all, 1 decimal; null with 0 units.
- `unitStatusNote`, `typeBreakdown`: KPI notes ("75 occupied, 4 vacant", "3 residential, 1 mixed use").
- `activeRentCentsByProperty(leases)`: monthly rent per property (`startedRentCents`), for the cards, the table and the property page.
- `buildPropertyRows(properties, units, leases)`: a `PropertyRow` per property (Properties page, tenants By property).
- `sumCents`, `formatAddress`, `propertyStatus` (the badge on cards and in the table: "1 vacant", "1 under maintenance", "1 reserved", "Fully occupied" only when every unit is occupied). Tests: `stats.test.ts`.
- `buildUnitRows`, `UnitRow`, `needsAttention`, `primaryTenantName`: units of one property with their active / draft lease (sorted with `compareNatural`).

## PropertiesPage.tsx
- `PropertiesPage`: /properties. KPIs: the Owner gets `PortfolioCards`; a manager gets Total properties, Total units and Occupancy. GET /units only for counts by status, GET /leases (ACTIVE) for rent. Toolbar: search, Type, Manager (OWNER), then at the right a compact "Sort: ..." select in Cards view and the Cards / Table `ViewToggle` (`useListView("properties", "cards")`). Sorting, search, filters and paging run in the browser and live in the URL (`useClientTable` `inUrl`): `?q=&type=&manager=&sort=value-desc&page=`; newest first without a sort (`propertySorts`). When the toolbar is full (Cards view at 1280) the sort and the toggle move to a second row together. The photo area of the cards shows only when at least one property has a photo. Edit property from a card or row opens `PropertyFormModal` here. Add property uses `useAddPropertyFlow`. With no properties: only the header and `NoProperties`. Phones: always the list cards, search plus a "Filters" sheet with Type, Manager (OWNER) and Sort by.

## propertySorts.ts
- `propertySorts(showMoney)`: `sorts` for `useClientTable` and `options` for `SortSelect`, with the same keys: name, purchaseDate (Closing date), value (Current value), gain, purchasePrice, squareFeet, yearBuilt, units, occupancy. value, gain and purchasePrice are Owner only: for a manager they don't exist, so one in the URL is ignored.
- Tests: `propertySorts.test.ts`.

## portfolio.ts
- `startedRentCents(lease)`: one lease's month of rent, 0 unless it is ACTIVE and has started: the one rule for every "Monthly rent" total. `totalStartedRentCents(leases)`: its sum (also the Leases page card).
- `portfolioTotals(properties, leases)`: the Owner's totals over every property, in cents: purchase price (null when no property has one), monthly and yearly rent of ACTIVE leases that have started (other frequencies as a month's worth, `monthlyRentCents`), gross yield (yearly rent ÷ price, only properties with a price above $0) and the counts for the captions. Tests (with occupancy): `portfolio.test.ts`.

## PortfolioCards.tsx
- `PortfolioCards({ properties, units, leases, ready, kpi })`: Owner only, the KPI cards Total purchase price, Occupancy, Monthly rent and Gross yield (with an info hint). Filters don't change them.

## gainInfo.ts, Gain.tsx
- `gainInfo(change, percent)`: direction, text without a minus sign and the spoken text ("Up ..." / "Down ..."); "No change" for $0, null when unknown.
- `Gain({ change, percent, chip })`: "▲ $14,500.00 (3.5%)" green, "▼ ..." red, "No change" grey, nothing for null. Use it for every gain.
- Tests: `gainInfo.test.ts`.

## facts.ts
- `homeStats` (beds / baths / sqft that are set; 0 beds counts), `factsLine` ("2 beds · 2.5 baths · 3,150 sqft · built 1925 · Rensselaer County"), `occupancyText` ("3 of 4 units occupied"), `buildingTypeLabel(types, key)`, `propertyTags(property, types)` (property type and building type, never beds: those belong to the units; a repeated name shows once), `detailsSet` (how many details are filled in), `formatCount` ("8,712").
- Tests: `facts.test.ts`.

## PropertyTags.tsx
- `PropertyTags({ property, onPhoto })`: those tags as small neutral badges (up to 2); used on the cards (on the photo, else on top; on phones next to the status) and the property page header, not in the table.

## ZillowLink.tsx
- `ZillowLink({ property, iconOnly })`: "Open on Zillow" (or only its icon) in a new tab with `noopener noreferrer`; nothing without an https link.

## PropertyRowMenu.tsx
- `PropertyRowActions`: the actions of a card or row: the Zillow icon and the ⋮ (View property, Edit property with `property.edit`). Delete is only on the property page.

## AddPropertyFlow.tsx
- `useAddPropertyFlow()`: `{ open, modals }`. `open()` shows PropertyFormModal; after a create with a "Number of units" it runs the "Add unit 1 of N" chain (`UnitFormModal`, a new key per step). The page renders `modals` once, so the chain survives the page leaving its no-properties state. Used by Dashboard, Properties, Units, Leases and Rent Roll.

## PropertyCard.tsx
- `PropertyCard({ row, showPhoto, showMoney, onEdit, compact, photoClassName, from })`: the card of the Cards view. `compact` (tenants By property view): a 120px photo or placeholder, no value / purchase line and no footer; the rest is the same. `photoClassName`: another photo height or placeholder colour (By property: the 200px banner, a darker placeholder on the panels). A link stretched over it opens the property (`from`, "properties" by default); `PropertyRowActions` sit above it. Facts line, Occupied X/Y, Occupancy, Monthly rent, Vacant; Owner: current value with a gain chip and the purchase price; closing date for everyone. `PropertyCardSkeleton`: its loading shape.
- `PropertyImage({ property, className, children })`: the cover photo (`photoUrl`, cover-cropped, alt = property name); a neutral block with a building icon when there is no photo or the image fails to load. `children` go on top. `ManagerLine`: "Name, Property Manager" / "Name +2" / "No manager assigned".
- `PropertyRow`: one property plus its counts by status, occupancy and rent.

## PropertiesTable.tsx
- `PropertiesTable`: the Table view (DataTable; a row opens the detail). Columns that belong together share one, with one sort each in the header (`MergedSortHeader`). Owner: Name, Sqft · Built, Units · Occupancy, Price · Closing, Value · Gain, actions; from 1440px also Monthly rent. Manager: Name, Beds/baths, Sqft · Built, Units · Occupancy, Monthly rent, Closing date, actions; from 1440px also County. No sideways scroll from 1280px. Phones: a `CardList` with the same facts, value and gain, and actions.

## PropertyDetailPage.tsx
- `PropertyDetailPage`: /properties/:id. On top "[←] Properties › {name} [✕]" (`BackBreadcrumb`): with `PropertyPageState` `from: "properties"` (or `"tenants"`, the By property view: the crumb is Tenants) back goes back in history and keeps the list's filters, else it opens /properties. Sets the page title. "Property not found" on 404.
- Header card: the photo at full width only when there is one; the tags (`PropertyTags`) and the buttons "Edit property" (`property.edit`), "Add unit" (primary, `unit.create`) and the ⋮ (Add / Change photo, Remove photo, Delete property); then the big line and beds | baths | sqft (`HomeStats`, hidden when none is set). The big line (`Headline`) is the current value, or the purchase price, with the name and address under it; without a value, and for managers, the name is the big line.
- Overview: left `PropertyDetailsCard`, Description, Units needing attention; right `PropertyValueCard` (`property.value`: Owner) and Managers. Units and Documents tabs (?tab=, `useTabParam`). Unit rows open the unit page with `from: "property"`; on the Units tab they also have the ⋮ (`UnitRowMenu`).

## PropertyDetailsCard.tsx
- `PropertyDetailsCard`: icon tiles for the details that are set (building type, year built, lot size, county, occupancy, monthly rent, tax parcel ID; Owner: value per sqft and annual property tax; manager: closing date and "Open on Zillow"). "Edit details", or "Add details" while fewer than 2 are set; both open Edit property at Details.

## PropertyValueCard.tsx
- `PropertyValueCard`: Owner only: current value with its "As of" date and gain, purchase price, closing date, "Open on Zillow", and "Edit value" / "Add value" (opens Edit property at Value).

## PropertyPhoto.tsx
- `usePropertyPhotoActions(property)`: the menu `items` "Add photo" / "Change photo" (checked with `checkFile(PHOTO_RULE)` first: JPEG, PNG, WebP, max 5 MB) and "Remove photo" (ConfirmDialog), `uploading`, and `elements` (hidden file input and dialog) to render once. Errors as toasts.

## PropertyUnitsTable.tsx
- `PropertyUnitsTable`: units with tenant, rent, lease and status (expiring leases show "Expiring"); 25 per page; optional `onRowClick` and `menu` (the ⋮ of a row or card). On phones flat cards inside the parent card (unit, type · sq ft, status, Tenant / Lease, Rent); the card is a button that opens the unit page. A null listed rent shows "Not set"; a null floor area is left out.

## PropertyManagersCard.tsx
- `PropertyManagersCard`: "Managers" / "Who manages this property": a tile per assigned manager (avatar, name, email with Copy; GET /properties/:id/managers); OWNER can Remove (ConfirmDialog) and Assign from GET /managers. Shows backend 400 / 409 messages.

## yearBuilt.ts
- `MIN_YEAR_BUILT` (1600), `maxYearBuilt(today)`: this UTC year + 5. `yearBuiltError(text, today)`: the form message or null ("" is fine). `yearBuiltValue(text)`: number or null.
- Tests: `yearBuilt.test.ts` (limits, decimals, text, empty).

## propertyForm.ts
- The form without its UI: `makePropertySchema(original?, today?)` (limits from rules.md; dates not after today, UTC), `propertyFormDefaults`, `PROPERTY_FIELDS` (for server errors), `propertyCreateBody` and `propertyUpdateBody(values, property, { money })`: only changed fields, null when cleared, and with `money: false` (a manager) never an Owner-only key, because the API answers 403 even for null. `currentValueAsOf` is sent only when the user picked another date and there is a current value.
- Tests: `propertyForm.test.ts`.

## PropertyFormModal.tsx
- `PropertyFormModal`: add / edit modal (react-hook-form + zod). Add: the basics, purchase price (Owner), closing date, "Number of units" (0–200, not sent; `unit.create`) and "Assign managers" (`manager.assign`). Edit: the basics, Details, and Value (Owner; a manager has the closing date under Details). `section` ("details" / "value") scrolls there and focuses its first field. `onCreated(property, unitCount)`, server errors under fields or at the top, "Discard changes?" on close. Mount it only while open.

The desktop Cards view uses the design system `CardGrid` (equal-width columns; long text never widens a card).
