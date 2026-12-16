# src/features/shared

Small page pieces used by more than one feature area (built only from design system components). Not domain logic.

## DetailParts.tsx

Pieces of the detail pages (`/properties/:id`, `/leases/:id`, `/tenants/:id`, `/units/:id`).

- `BackBreadcrumb({ parent, current, backInHistory })`: one line on top of a detail page, "[←] Parent › Current [✕]". The arrow (aria-label "Back to {Parent}", 44px on phones), the Parent crumb, the ✕ at the right end (aria-label and tooltip "Close", 44px on phones, 32px from md) and Esc (`useEscapeClose`) go to the same place: back in history when `backInHistory` and there is an in-app entry (keeps the list's month, filters and search), else `parent.to`. The crumb is a real link (ctrl / middle click opens a new tab). Never wraps: Parent shortens with an ellipsis, Current stays whole (`aria-current="page"`). `Crumb`: `{ label, to }`.
- `Crumb`: one breadcrumb link (`label`, `to`).
- `Tile({ label, value, note, loading, className })`: KPI tile inside the header card; a string number shrinks to fit (`FitNumber`); skeleton while `loading`.
- `PageSkeleton({ top, tiles })`: the header card placeholder while a tenant or unit loads.

## detailNav.ts
- `useGoBack(parent, backInHistory)`: `goBack()` leaves a detail page like its back arrow (back in history when opened from inside the app, else `parent.to`); used by `BackBreadcrumb` and after a Delete. `canGoBack()`.
- `useTabParam(tabs)`: the tab in ?tab= (unknown or hidden: the first) and a setter that replaces the URL and keeps the router state. Tenant, unit and property pages.

## escapeClose.ts
- `canEscapeClose(event, doc)`: true for a plain, single Esc when no modal, drawer or menu is open and focus isn't in a text field or select.
- `useEscapeClose(onClose)`: calls `onClose` on such an Esc. Listens on window in the capture phase, before Radix and `KebabMenu` close their layer, so one Esc never closes both the layer and the page.

## WakingNotice.tsx
- `WakingNotice({ className })`: "Waking up the server… this can take up to a minute." (polite live region) while `useServerWaking()` is true; empty otherwise. Used under `FullPageLoading` and above the page in `AppLayout`.

## NoProperties.tsx
- `NoProperties({ onAdd })`: the page body when the user has no properties. With `property.create`: owner "Add your first property", manager "No properties assigned to you yet" / "Add a property (you'll manage it), or ask the owner to assign you one.", both with an Add property button that calls `onAdd`. Without it: "Ask the owner to assign you a property." Used by Dashboard, Properties, Units, Leases and Rent Roll.

## rentReminder.ts
- `rentReminderLinks(input)`: Call (tel:) and Email reminder (mailto:) links for an overdue lease: To the main tenant only (co-tenants are never CC'd), subject "Rent reminder – {property} {unit}", the reminder body (balance and due date via `format.ts`, days via `daysSince`, signed with the user's name). `tel` / `mailto` are null without a phone / email. Used by the lease page and the Rent Roll menu. The body quotes `overdue` ("your rent of $1,200.00 … is 12 days overdue"), never the whole balance (it can include rent billed early); `overdue: null` leaves the amount out.
- `RentReminderInput`, `RentReminderLinks`: its types.

## ContactLink.tsx
- `ContactLink({ kind, value, wrap, empty })` (`empty`: shown without a value, a dash by default): a tenant's phone (`tel:` via `telHref`) or email (`mailto:` via `mailtoHref`) as a link to the user's own phone / email app, plus a 28px copy button (44px tap area) that shows "Phone number copied" / "Email copied" (`copyText`, works on plain http too; "Couldn't copy" info toast if both ways fail). Clicks and keys stop there, so it never opens the card or table row it sits in; `pointer-events-auto` makes it tappable inside a `ListCard`. Truncates with a tooltip, or wraps with `wrap`. Dash when empty. Used by the Tenants table and cards and the lease Tenants tab.

## Missing.tsx
- `NotSet`: muted "Not set" (a unit's null rent or floor area). `NotProvided({ what })`: muted "Not provided", or "Email not provided" where there is no label.

## ContactActions.tsx
- `ContactActions({ name, phone, email })`: `ContactLink` as icon buttons: call (`tel:`), email (`mailto:`) and a ⋮ menu with "Copy phone number" / "Copy email". What is missing is left out; a phone without digits can only be copied. 44px on phones; sits on top of a row's stretched button. Used by the lease page's Leaseholders card, the unit page's primary tenant tile and the tenant page's Contact card. `ContactActionsProps`.

## CopyButton.tsx
- `CopyButton({ text, what })`: icon-only "Copy {what}" button (32px, 44px on phones) with the copy toast. For an `IconTile` action: lease number, property address, manager email.

## copyToast.ts
- `copyWithToast(text, what, anchor?)`: `copyText`, then an "Email copied" toast, or how to copy it by hand. Used by `ContactLink`, `ContactActions` and `CopyButton`.

## linkClass.ts
- `linkFocus`: rounded keyboard-only focus ring with no offset (`focus-ring-tight`), so it doesn't touch the next word. For inline links and link-style buttons.
- `textLink`: the green text link ("Back to Leases", "View all") with `linkFocus`.

## MobileFilters.tsx
Phone (under md) toolbar pieces; desktop toolbars use only the compact `SortSelect`.
- `MobileFilters({ count, resultCount, onClear, children })`: 44px "Filters" button with the active count; opens a bottom sheet (`Drawer side="bottom"`) holding `children`, with "Clear filters" and "Show N results". The count and "Clear filters" cover this page's filters only: the property (the sidebar's, app-wide) is labelled "Property (all pages)" in the sheet and is never counted or cleared.
- `SortSelect({ sort, onSortChange, options, id, compact })`: "Sort by" select for views without column headers (phones, desktop Cards view); writes the same `useClientTable` sort. `compact`: no visible label (aria-label "Sort by"), 224px wide, options read "Sort: Tenant, A to Z", for a desktop toolbar. `SortOption`: key, label, kind (labels "A to Z", "low to high", "soonest first"), optional `directions` with other words (Closing date: "oldest first" / "newest first").
- `FilterGroup({ label, children })`: a labelled block in the sheet for a control that isn't one field (status segments, a chip).

## columnVisibility.ts
- `useColumnVisibility(page, known, defaults)`: a table's shown optional columns, saved in this browser (key `propertyos.{page}.columns`); returns `visible` (in `known` order), `toggle(key, shown)` and `reset()`. Storage errors fall back to the defaults. Used by the yearly Rent Roll.
- `parseSavedColumns(saved, known)`: the saved JSON list, filtered to known keys (null when missing or broken). Tested in `columnVisibility.test.ts`.

## listView.ts
- `ListView`: "cards" | "table", a main list's desktop view.
- `useListView(page, fallback)`: the saved choice (`useStoredView`, key `propertyos.{page}.view`). Used by Properties (default Cards; Tenants saves its 3 views under the same key pattern, `tenants/viewParam.ts`) and Leases, Units, Rent Roll (default Table). Phones ignore it (always cards).
- `BoardView`: "board" | "table". `useBoardView(page, fallback)`: the same for Maintenance (default Board; phones use it too).

## ViewToggle.tsx
- `ViewToggle({ value, onChange })`: the Cards / Table `SegmentedControl` (grid and list icons), placed at the right end of the desktop toolbar on the 5 main lists. Hidden on phones.
- `BoardViewToggle({ value, onChange })`: the Board / Table control on Maintenance (also on phones).

## Rating.tsx
- `RatingText({ rating, count?, compact?, className? })`: "★ 4.7 (3 ratings)" (`compact`: "(3)"); Dash when not rated. Vendor cards, table, drawer and the Average rating KPI.
- `RatingStars({ value })`: five stars, `value` filled (read only, "4 stars out of 5" for screen readers). Ticket history and the vendor Tickets tab.
- `RatingInput({ value, onChange, aria-label | aria-labelledby, disabled })`: 1–5 picker as a radio group ("1 star" … "5 stars"): one tab stop, Arrow keys / Home / End move and pick, 44px targets, visible focus ring. Resolve modal and the resolved ticket's edit.

## PeriodPicker.tsx
- `PeriodPicker(props)`: ‹ label › with the middle button back to the current month / year (or `currentTitle` for another action); the middle button is at least 176px so "September 2026" and "2026" take the same space. `PeriodPickerProps`, `PeriodUnit`. Used by the Rent Roll and Expenses headers.
- `PeriodUnitSwitch({ value, onChange, label })`: the Month | Year `SegmentedControl` (full width on phones); the caller decides what switching does to the URL.

## averageNote.ts
- `averageNote(months, range, today)`: the note under an API average per month: "over 12 months", "over 3 months so far" while `range` includes `today` (pass `todayUTC()`, as the API counts in UTC), "No months yet" for 0 or null. Used by Expenses and Maintenance.

## MergedSortHeader.tsx
- `MergedSortHeader({ sort, onSortChange, keys })`: the header of a DataTable column that merges sortable columns: one sort button per merged column ("Rating · Jobs", "Tenant · Unit"), same look and cycle as DataTable's own. Use it as the column `header`, without `sortable`. `MergedSortHeaderProps`.

## Tests (`npm test`)
- `averageNote.test.ts`: so far / past / no months yet.
- `escapeClose.test.ts`: Esc closes the page only with no open layer, no text field focused, no modifier and no key repeat.
- `rentReminder.test.ts`: the email quotes the overdue amount, leaves it out when unknown, no links without email or phone.
