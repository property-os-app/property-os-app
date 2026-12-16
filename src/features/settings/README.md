# src/features/settings

Settings: the General tab (theme, saved on this device, no API), the Lease templates tab (built in `src/features/lease-templates`) and, for the owner only, Users and Permissions (which properties each manager sees and what they may change), Billing (automatic rent billing), Expense categories, Expense types and the Audit log.

## theme.ts
- `ThemePreference`: `"light" | "dark" | "system"`.
- `THEME_KEY`: localStorage key `"propertyos.theme"`. The inline script in `index.html` reads the same key before the app loads, so there is no light flash.
- `readThemePreference()`: saved preference, `"light"` when missing, invalid or storage is blocked.
- `saveThemePreference(preference)`: saves it; ignores blocked storage.
- `darkMediaQuery()`: the `prefers-color-scheme: dark` media query, or null.
- `applyTheme(dark)`: adds or removes the `dark` class on `<html>`; every design system component follows it.

## themeContext.ts
- `useTheme()`: `{ preference, resolved, setPreference }`. Only inside `ThemeProvider`.
- `ThemeContext`, `ThemeContextValue`: the context and its type.

## ThemeProvider.tsx
- `ThemeProvider`: holds the preference, applies the `dark` class, and on "system" follows the computer's setting live. Mounted at the app root (`src/app/providers.tsx`), so the login page uses it too. Sign-out does not clear it.

## themeReveal.ts
- `changeThemeWithReveal(origin, dark, setPreference)`: saves "light" or "dark" (same key as Settings) and shows the new theme in a circle growing from `origin` over 400 ms (View Transitions API). No support or reduced motion: instant. Used by the Topbar ThemeSwitch; Settings stays instant. The CSS that turns off the default cross-fade is in `src/index.css`.

## SettingsFrame.tsx
- `SettingsFrame({ active, children })`: PageHeader "Settings" + `SettingsLayout` left nav: General, "Users and Permissions" (`access.manage`) and "Billing" (`billing.manage`) for the owner only, "Lease templates" for everyone (the page lives in `features/lease-templates`), then "Expense categories", "Expense types" and "Audit log" for the Owner.
- `SettingsTab`: `"general" | "users" | "billing" | "templates" | "expense-categories" | "expense-types" | "audit-log"`.

## ExpenseListPage.tsx
- `ExpenseCategoriesPage`, `ExpenseTypesPage`: `/settings/expense-categories` and `/settings/expense-types`, Owner only (others go to `/settings`). The list in order with up / down buttons (saved with PUT /order, optimistic), "Built-in" / "Archived" badges, the default type or deductible flag, "Used by N expenses"; "Show archived (n)". Kebab: Edit (label; a category's default type; a custom type's deductible: a built-in's can't change), Archive / Unarchive, Delete (custom items only; a 409 shows the message with "Archive instead"). Add opens the same modal (`ListItemModal`).

## ListItemModal.tsx
- `ListItemModal({ list, item, types, onClose, onCreated?, onExists? })`: add or edit a category (label, default type) or a type (label, Tax deductible; fixed on built-ins, with a warning when a used custom type changes). Backend errors under their field or on top. `onCreated(item)`: after an add. `onExists({ label, archived })`: an add that hits the 409 "already exists" goes to the caller instead of showing the error (the expense form selects the existing one).

## expenseLists.ts
- `moveKey(all, visible, key, direction)`: the full new order after moving one visible item past its visible neighbour (null at an end). `orderByKeys(items, keys)`: items in that order.
- `LIST_WORDS`: "category" / "type" words per list. `usageText(count)`: "Not used yet" / "Used by 3 expenses". `suggestsArchive(message)`: the 409 asks to archive instead.
- `isCategory(item)`: a category, not a type. `alreadyExists(message)`: the 409 label clash → `{ archived }`, else null. `findByLabel(items, label)`: the item with that label, ignoring case and spaces.

## AuditLogPage.tsx
- `AuditLogPage`: `/settings/audit-log`, Owner only. GET /audit-log newest first, 25 per page. Filters: Record type, From / To (a reversed range shows an error and doesn't load), "Only this record" chip, Clear all. Record type filter: Expenses, Payments, Refunds (`PaymentRefund`), Charges, Property values (`Property`). Table from md (When / who, Action badge, Record (EXP / PMT / RFD / INV number; expenses link to `/expenses/<id>` with `from: "audit-log"`; a property shows its name and links to its page; "(deleted)" on the delete entry), Changes, wrapping so it fits), cards on phones. Loading, empty and error states.

## AuditEntryDetails.tsx
- `AuditEntryDetails({ entry, lookup })`: an edit's "Amount: $52.50 → $45.00" lines (expense, payment, refund, adjusted charge; a line with no "from", like the reason, shows only its value), or a deleted expense's / payment's / refund's summary and its deleted documents, or a recorded refund's summary.

## auditText.ts
- `AuditLookup`: optional name lookups (category, type, work type, property, unit, vendor). `AUDIT_FIELD_LABELS`: field → label, in form order.
- `auditActionLabel(action)`: "Edited", "Deleted" (expenses), "Payment edited", "Payment deleted", "Refund recorded", "Refund edited", "Refund deleted", "Charge adjusted", "Property value edited", else readable. `auditValueText(field, value, lookup)`: money, dates (also `paymentDate`, `refundedOn`), hours, payment method (`method` too), names; null → "–".
- `auditChangeLines(entry, lookup)`: one line per changed field; a refund edit adds a Deductions line (`deductionsText`: "Cleaning $100.00, Keys $50.00" or "None"); charge.adjusted gives Amount, Invoice (old → new) and Reason. `moneyRecordSummary(entry)`: payment.deleted / refund.deleted ("$900.00 · Zelle · Nov 20, 2026 · for PMT-… · kept: Cleaning $100.00" and the documents) and refund.created (no documents). `isUpdatedDetails`, `isDeletedDetails`: shape checks of `details`. `deletedSummary(entry)`: "Boiler repair · $640.00 · Repairs & Maintenance · Maple Court" and the document names. `auditRecordNumber(entry)`: "EXP-2026-0042", "RFD-…", "PMT-…", an adjusted charge's old "INV-…", a property's name, or null.

## useAuditLookup.ts
- `useAuditLookup()`: an `AuditLookup` from the cached categories, types, work types, properties, units and vendors.

## BillingPage.tsx
- `BillingPage`: `/settings/billing`, Owner only (`billing.manage`; managers are sent to `/settings`). "Automatic rent billing" card: "Bill rent [1–28] days before the due date" with the example under it from the picked value (`leadDaysExample`), Save (enabled after a change; the backend's 400 message under the field; toast on success). "Run billing now" card: a small button ("Running billing…" while it runs) and the result inline under it, no modal or toast: created count, the run day and bill-through date, the four skipped counts, and one line per created charge (lease number linking to the lease's Ledger tab, month, due date, amount). A failed run shows an InlineError with Retry in the same place.

## billing.ts
- `LEAD_DAY_OPTIONS`: 1 to 28, every value PATCH /settings/billing accepts.
- `billOnDate(dueDate, leadDays)`: the day rent due on `dueDate` is billed (due date − lead days).
- `leadDaysExample(leadDays)`: "Due Nov 1 → billed Oct 18", using the 1st of next month (UTC).

## SettingsPage.tsx
- `SettingsPage`: `/settings`, the General tab. An "Appearance" card with a Theme `SegmentedControl` (Dark / Light / System). Applies right away, no Save button, no toast.

## UsersPage.tsx
- `UsersPage`: `/settings/users`. Without `access.manage` it redirects to `/settings`. H2 + one line, search (name or email) and a "{n} members" badge, then `MembersTable` with the owner (from GET /auth/me, "All properties", no kebab) and every manager (GET /managers; scope names from GET /properties). Loading / error / no-match states; a "No managers yet" card when there are none. Opens `EditAccessDrawer`.

## MembersTable.tsx
- `MemberRow`: one row (id, name, email, role, scope text, `manager` on manager rows).
- `MembersTable`: DataTable from md up (Member, Role, Scope, kebab "Edit access" on manager rows; a manager row click opens it too; the owner row is a plain row: no pointer, no click), a `CardList` of `ListCard`s on phones (a manager card tap opens it).

## EditAccessDrawer.tsx
- `EditAccessDrawer({ manager, onClose })`: loads GET /managers/:id/access, GET /settings/permissions and GET /properties. Properties checklist with "Select all" and a "{name} won't see any property." warning when none is picked; switches grouped by catalog `group` (catalog order) with "On by default"; "Reset to defaults" sets only the switches. Save sends one PUT with both full lists (permissions in catalog order), toasts and closes; backend errors (400) show at the top. Closing with unsaved changes opens a "Discard changes?" ConfirmDialog. Full screen on phones (Drawer). Mount only while open.

## access.ts
- `groupCatalog(catalog)`: items grouped by `group`, keeping the API order.
- `defaultKeys(catalog)`: the keys with `default: true`.
- `sameSet(a, b)`: true when both sets hold the same values (dirty check).
- `managerPropertyNames(id, properties)`: names (A→Z) of the properties whose embedded `managers` include the manager.
- `scopeText(manager, properties)`: "No properties", up to 2 names, or "N properties"; falls back to `assignedPropertyCount` without the list.

## hooks.ts
- `usePermissionCatalog()`: GET /settings/permissions (owner), kept 1 hour.
- `useManagerAccess(userId)`: GET /managers/:userId/access (owner).
- `useBillingSettings(enabled)`: GET /settings/billing (owner; pass `false` for managers, who get 403).
- `useUpdateBilling()`: PATCH /settings/billing { billingLeadDays }; stores the answer in the cache.
- `useRunBilling()`: POST /settings/billing/run; then `refreshAfterMoneyChange` (rent roll, leases and ledgers, tenants).
- `useUpdateManagerAccess(userId)`: PUT /managers/:userId/access; then refreshes every `managers` query (list, access) and every `properties` query (lists, details, the Property page Managers card, the scope picker).
- `useCreateListItem(list)`, `useUpdateListItem(list)`, `useArchiveListItem(list)` (`{ key, archive }`), `useDeleteListItem(list)`: POST, PATCH, archive / unarchive and DELETE on /expenses/categories or /expenses/types; each refreshes the lists and every expense query (labels).
- `useReorderList(list)`: PUT /expenses/{list}/order with every key; the new order shows at once and rolls back on error.
- `useAuditLog(query, { enabled? })`: GET /audit-log, one page (the last stays on screen while the next loads).

## keys.ts
- `settingsKeys`: `permissions`, `billing`, `auditLog` (prefix), `auditLogPage(query)`. Manager access is `managerKeys.access(userId)` in `features/properties/keys.ts`, so invalidating `managerKeys.all` covers it.

## Tests (`npm test`)
- `access.test.ts`: `groupCatalog`, `defaultKeys`, `sameSet`, `managerPropertyNames`, `scopeText`.
- `expenseLists.test.ts`: `moveKey` (with archived items hidden, ends), `orderByKeys`, `usageText`, `suggestsArchive`, `alreadyExists` (archived or not), `findByLabel`, `isCategory`.
- `auditText.test.ts`: action labels, value formatting, change lines in form order, deleted summary, record number; payment / refund edits with deductions, the adjusted charge, payment and refund summaries, property value changes.
- `billing.test.ts`: `billOnDate` (across months and years), `leadDaysExample` (14 → "Due Nov 1 → billed Oct 18", 1, 28, year change), the 1–28 options.
