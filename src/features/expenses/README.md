# src/features/expenses

Expenses: the /expenses page (summary KPIs, the deductible split, filters, the paginated list with a "Total, filtered" row, the "Breakdown" by type and category) with a Rent Roll-style period picker, the /expenses/:id page (approval actions, details, documents and audit history), and the add / edit modal (hours × rate, paid on, invoices and payment slips). Categories, types and work types always come from the API (the Owner edits the first two in Settings), never hard-coded. GET /expenses is paginated on the server. Managers see only expenses on their assigned properties; portfolio-wide expenses (no property) are Owner only. "Add expense" needs `expenses.record`; every other button comes from the expense's `allowedActions`. API: ../property-os-api/docs/frontend-handoff/API.md ("Expenses").

## keys.ts
- `expenseKeys`: `all`, `lists`, `list(query)`, `summary(query)`, `detail(id)`; outside `all`: `catalogAll`, `catalog(list)`, `catalogList(list, includeArchived)` (the category / type lists) and `workTypes`.

## hooks.ts
- `useExpenses(query, { enabled? })`: GET /expenses, one page; the last page stays on screen while the next loads (`isPlaceholderData`).
- `useExpenseSummary(query)`: GET /expenses/summary (KPIs and "By category").
- `useExpense(id, placeholder?)`: GET /expenses/:id (404 also when out of scope).
- `useExpenseCategories({ includeArchived? })`, `useExpenseTypes({ includeArchived? })`: GET /expenses/categories and /expenses/types (forms ask without archived items, filters and Settings with them), kept 5 minutes. `useWorkTypes()`: GET /expenses/work-types, fetched once.
- `useCreateExpense()`: `{ body, files? }`; with files one multipart POST (`expenseFormData`, no retry), else JSON. The answer's `documents` refresh the expense's document list.
- `useCreateExpense()`, `useUpdateExpense()`, `useExpenseAction()` (`{ id, action: approve | reject | void, reason? }`), `useDeleteExpense()`: the writes. Each puts the saved expense in the cache and refreshes every expense query (lists, summaries, vendor lists) vendors (`expenseCount`) and tickets (a linked expense changes the ticket's `actualCost` and the maintenance cost KPIs), plus the category / type counts and the audit log. Delete also drops the expense's document list. A 409 (already approved, changed at the same time) refreshes the same, so the screen shows the current state. `ExpenseAction`.

## period.ts
- The period in the URL: `?year=2025` (Year, the default; this year is left out), `?period=month&month=2026-11`, `?period=custom&from=…&to=…`. `PeriodKind`, `PERIOD_KINDS`, `PeriodFilters`, `DateRange`, `MIN_YEAR` (2000). String math only, from the local today.
- `isValidYear`, `isValidMonth`: 2000 up to this year / month. `periodYear`, `periodMonth`: the one shown (this one when missing or invalid). `customRange(f)`: both dates valid, in order, else null. `shownKind(f)`: "custom" only with a valid range.
- `periodRange(f, today)`: from / to sent to the API (whole year, whole month with leap years, or the custom range). `daysInMonth(y, m)`.
- `periodLabel(f, today)`: "2026", "Nov 2026" or "Oct 1 – Nov 28, 2026" (`rangeText`). `isCurrentPeriod`.
- `canShift(f, step, today)`, `shiftPeriod(f, step, today)`, `currentPeriod(f)`: the ‹ › arrows and the middle button (never past the current period; a custom range doesn't move).
- `switchPeriod(f, to, today)`: Month | Year like the Rent Roll (to Year: that month's or the range's year; to Month: this month in the current year, else January). `setCustom(range)`.

## ExpensePeriodControl.tsx
- `ExpensePeriodControl({ filters, onChange, today })`: [Month | Year] (`PeriodUnitSwitch`), ‹ label › (`PeriodPicker`, shared with the Rent Roll), "Custom range" and its ✕. Custom range opens a From / To modal (both required, To on or after From); then the label shows the range (a click edits it), the arrows are disabled and ✕ goes back to the range's year. The ✕ keeps its space when hidden. Phones: stacked, full width.

## expenseQuery.ts
- `ExpenseFilters`, `initialExpenseFilters`: the URL filters (`portfolio`, `category`, `vendor`, `workType`, `status`, `paid`, `deductible`, the period's `period`, `year`, `month`, `from`, `to`, and `voided`); `paid` and `deductible` become the `paid` / `taxDeductible` booleans. `EXPENSE_STATUSES`, `EXPENSE_SORT_KEYS`, `DEFAULT_EXPENSE_SORT` (date, newest first), `EXPENSE_PAGE_SIZE` (25).
- `expenseFilterValues({ isOwner, categories, vendors, workTypes, today })`: allowed URL values (Portfolio-wide only for the Owner; year and month up to today).
- `activeExpenseFilterCount(f)`: the phone "Filters" count (the period sits in the header, so it isn't counted).
- `expenseRange(f, today)`: the period's from / to (`periodRange`), `isPortfolioOnly(f, isOwner)`.
- `expenseQuery(input)`: GET /expenses query: always from / to; "Portfolio-wide only" → `allProperties=true` and never `propertyId`; otherwise the sidebar scope as `propertyId`; defaults left out.
- `expenseSummaryQuery(input)`: the range and property only (other filters don't change the KPIs). The summary has no portfolio-only option, so "Portfolio-wide only" leaves out `propertyId`.

## expenseText.ts
- `PORTFOLIO_WIDE`: "Portfolio-wide" (an expense with no property). `propertyText(e)`, `propertyLine(e)`: "Maple Court · Unit 4B".
- `isAutoApproved(e)`: approved by its creator (the Owner's own expenses are approved on creation).
- `expenseTimeline(e)`: the approval steps (recorded; approved or "Approved automatically (Owner)"; rejected and voided with reasons; waiting).
- `deleteConsequence(expense, isOwner)`: the delete confirm text, ending "Also deletes its N documents. Recorded in the audit log." (documents part only when it has some).

## form.ts
- `expenseSchema`, `ExpenseFormInput`, `ExpenseFormOutput`, `ExpenseField`, `EXPENSE_FIELDS`, `PORTFOLIO` (the Property select's portfolio-wide value): rules.md "Expenses".
- `expenseDefaults(expense?, scope?)`: a new one starts today, on the scope's property, with no type until a category is picked. Fields include `workType`, `hours` (text), `hourlyRate`, `paidOn`; hours and rate go together and make the amount optional.
- `usesHoursRate(values)`: both hours and rate are filled.
- `createExpenseBody(values)`: no `propertyId` for portfolio-wide, the amount as a number, and no amount when hours × rate is used (the server works it out).
- `amountClearsHoursRate(values, expense)`: on an hours × rate expense, the amount was typed to something else (shows "Changing the amount clears hours × rate").
- `expenseChanges(values, expense)`: only changes (null when cleared); a category change also sends `type`, a property change also sends `unitId`; an expense from a ticket never sends property or unit. Hours or rate changed: both are sent (the server recomputes); only the amount changed: only the amount (the server clears hours and rate).
- `expenseErrorField(message)`: property, unit and vendor messages (403 / 400 / 404 / 409) to their field; others by their leading field name.

## catalog.ts
- `formOptions(items, current?)`: a form select's options: active items only, plus the expense's own archived one as "{label} (archived)".
- `filterOptions(items)`: every item, archived ones marked. `catalogLabel(items, key)`: the label, or the key while loading. `CatalogItem`, `CatalogOption`.

## hoursRate.ts
- `hoursToHundredths(text)`, `formatHours(hundredths)`: hours as whole hundredths ("1.75" → 175 → "1.75"). `MAX_HOURS_HUNDREDTHS`.
- `hoursRateCents(hours, rateCents)`: hours × rate in cents, rounded half up (BigInt, no float math). `computedAmountCents(hours, rate)`: the same from form values, or null.
- `hoursRateLine(hours, rate)`: "1.75 h × $30.00 = $52.50", or null when either is missing.

## expenseFiles.ts
- `ExpenseFileField` (`invoiceFiles` | `paymentFiles`), `PickedExpenseFile`, `ExpenseFiles`, `NO_FILES`, `MAX_FILES_PER_FIELD` (10), `MAX_TOTAL_BYTES` (50 MB).
- `addExpenseFiles(files, field, incoming)`: checks each file with the document rule, then 10 per field and 50 MB in total; returns the files and one message per refused file. `removeExpenseFile`, `hasFiles`, `totalBytes`.
- `expenseFormData(body, files)`: the multipart body: `data` (JSON) then each file under its field, no `[]`.
- `parseFileError(message)`, `applyFileErrors(files, messages)`: the server's "invoiceFiles[1] (scan.exe): …" messages go under that file; the rest are returned.

## documentRules.ts
- `canUploadExpenseDocument(me, expense)`: the Owner always; a manager with `expense.record` while it is not voided. `canDeleteExpenseDocument(me, expense, doc)`: the Owner any; a manager only their own upload on a non-voided expense.
- `EXPENSE_DOCUMENT_GROUPS`, `groupExpenseDocuments(docs)`: Invoices (INVOICE), Payment slips (PAYMENT_PROOF), Other.

## ExpenseFilesField.tsx
- `ExpenseFilesField`: one upload field of the form (drop zone, the picked files with remove, a per-file server error, "n of 10").

## ExpenseDocuments.tsx
- `ExpenseDocuments({ expense })`: the drawer's Documents section: the three groups, View (PDF and images only), Download, Delete (by `documentRules`), "Add document" (upload later, default category Invoice).

## ExpenseHistory.tsx
- `ExpenseHistory({ expenseId })`: the Owner's "Changes (audit log)": GET /audit-log for this expense, each edit as who, when and "from → to" lines.

## ExpenseParts.tsx
- `ExpenseTaxBadge`: "Deductible" / "Not deductible". `UnpaidBadge`: "Unpaid" when `paidOn` is null.
- `ExpenseStatusBadges`: `StatusBadge domain="approval"` plus "Voided". `ExpenseAmount`: struck through when voided.
- `ExpenseTicketLink`: "Ticket #1025" to `/maintenance?ticket=…` for an expense a ticket's resolve recorded (stops the click, so it never opens the row); nothing otherwise. Used in the table (under the description), the card note and the drawer.

## ExpensesPage.tsx
- `ExpensesPage`: /expenses. An old `?expense=<id>` link redirects to `/expenses/<id>` (replace). Header: the period control, then "Add expense"; KPIs from the summary (Total for the period with the % vs the same period last year ("–" when null), Largest category, Average monthly (the API's `averageMonthly` over `averageMonths`, the months up to today; note from `averageNote`: "over 12 months", "over 3 months so far" while the period includes today, "No months yet"), Pending approvals: count, amount, a click filters to pending); toolbar (search, Property = sidebar scope + "Portfolio-wide only" for the Owner, Category, Vendor (archived marked), Status, "Pending approval" chip, Include voided, Clear all, then Sort in Cards view and the Cards / Table toggle, saved with `useListView("expenses", "table")`); the list (flex-1, min-w-0) beside a fixed 320px "By category" from 1536px (under it below 1536px, so the table fits its space). Also Work type, "Paid and unpaid" and "Deductible or not" filters, and the "Deductible $X · Not deductible $Y" line under the KPIs. Search placeholder "Search expenses". Everything in the URL (`useServerTable`): `?q=&portfolio=&category=&vendor=&status=&period=&year=&month=&from=&to=&voided=&sort=&page=`. A row or card opens `/expenses/<id>` with `from: "expenses"`, so Back returns to this exact list. A page past the end goes to the last page. Phones: search, the "Filters" sheet, the Pending chip, the list cards.

## ExpensesTable.tsx
- `ExpensesTable`: DataTable (Date, Description with "EXP-… · category label · vendor" (and the ticket link) under it, Property ("Portfolio-wide") + unit, Amount, Status; Date and Amount sort on the server) with the sticky "Total, filtered" row (`totals.approvedAmount`) and "+ $X pending (n)". Cards (phones, desktop Cards view in a grid): `ListCard`s with the totals in a summary card. "Unpaid" badge in the Status column and on cards. Voided rows muted and struck through; dimmed while the next page loads.

## CategoryBreakdown.tsx
- `CategoryBreakdown`: "Breakdown" card for the range: By type (label, with the deductible flag when the label doesn't say it) and By category (`HBarList`, label, amount and %, largest first); loading, empty and error states.

## ExpensePage.tsx
- `ExpensePage`: /expenses/:id, built like the lease, tenant and unit pages. `BackBreadcrumb` "[←] Expenses › EXP-… [✕]" (the crumb from `origin.ts`; ✕ and Esc go back). Header card: amount (struck through when voided), description, number · date · category · type, status / Deductible / Unpaid badges; buttons only from `allowedActions` (Delete, Void, Edit, Reject, Approve; same modals and confirms; Delete then goes back); the pending / rejected / voided notes. Tabs in `?tab=`: Details (`ExpenseDetailsTab`), Documents (`ExpenseDocuments`), History (approval timeline, plus "Changes" from the audit log for the Owner). 404: "Expense not found" (deleted ones only show in the audit log).

## ExpenseDetailsTab.tsx
- `ExpenseDetailsTab({ expense, onShowDocuments })`: SectionCards of IconTiles: Expense (date, category, type + tax badge, recorded by), Work (work type, hours × rate), Payment (method, reference, paid on or Unpaid, Payment slips), Links (property, unit, vendor (its page, `from: "expense"`), ticket as links; Invoices, full width), then Notes. `onShowDocuments` opens the Documents tab.

## ExpenseDocumentTile.tsx
- `ExpenseDocumentTile({ expense, category, icon, onShowDocuments, className })`: the Payment slips (`PAYMENT_PROOF`) or Invoices (`INVOICE`) tile, from the same documents query as the Documents tab: the count ("None yet" when empty), the newest file's name with View (PDF / images) and Download, "+N more in Documents" (opens that tab), and "+ Add payment slip" / "+ Add invoice" (a modal with `DocumentUpload`, that category preselected; shown only when `canUploadExpenseDocument` allows). An upload refreshes the tiles, the Documents list and its count.

## ExpenseTimeline.tsx
- `ExpenseTimeline({ expense })`: the approval steps (`expenseTimeline`) as a left-ruled list.

## origin.ts
- `ExpenseOrigin`, `ExpensePageState`: router state from every link into the page (`expenses`, `ticket` with `{ id, number }`, `vendor` with `{ id, name }`, `audit-log`).
- `expenseParent(state)`: the first crumb (Expenses; "Ticket #1025" → `/maintenance?ticket=…`; the vendor's name → `/vendors/<id>?tab=expenses`; Audit log), the Sidebar item, and whether Back goes back in history. `expensePath(id)`: `/expenses/<id>`.

## ExpenseFormModal.tsx
- `ExpenseFormModal({ expense?, onSaved?, onClose })`: add / edit modal. Type follows the category's default until picked by hand; Unit lists the chosen property's units and clears with the property; Vendor lists active vendors (plus the expense's own archived one); Reference hints "Transaction ID (optional)" for Venmo and Zelle; Work type; Hours and Hourly rate with the live "1.75 h × $30.00 = $52.50" line (on create the Amount becomes read-only and shows it; on the Owner's edit the Amount stays editable and typing a new one shows "Changing the amount clears hours × rate"); picking an hourly vendor fills an empty rate; Paid on; on create, "Invoices" under Vendor and "Payment slips / receipts" under Payment method, sent in the same request (server file errors under the file); "Portfolio-wide (no single property)" only for the Owner. Category and Type are searchable `Combobox`es (type to filter; active items only, plus the expense's own archived one). Owner only, one command under the list: with nothing typed, "+ Add new category…" / "+ Add new type…" opens `ListItemModal` (settings) on top; with text typed, only `+ Create "{text}"` (none when an item already has that label): a category is POSTed at once (defaultType: `newCategoryDefaultType`), a type after a small "Add "{text}" as Deductible / Not deductible" choice under the field (✕ cancels); toast, then it is selected. Managers get the search only. the new item is selected once its refreshed list has rendered (a category brings its default type unless a type was picked by hand). A 409 "already exists" closes it and selects the existing one with a note under the field ("… already exists, so it's selected"; an archived one says to unarchive it in Settings). A manager's rejected expense shows the reason and saves as "Save and resubmit" (even with no changes). Toasts say recorded / sent for approval / resubmitted.

## quickCreate.ts
- `createLabel(items, typed)`: the label for "+ Create" (trimmed, spaces collapsed), or null when nothing is typed, the list isn't loaded or an item has that label (any case).
- `newCategoryDefaultType(types, picked)`: the type picked in the form if active, else `OPERATING` (CPA deductible), else the first active type.
- `labelError(label)`: "Keep it under 60 characters." or "". `DEDUCTIBLE_TYPE`, `MAX_LIST_LABEL`.
- Tests: `quickCreate.test.ts`.

## ReasonModal.tsx
- `ReasonModal`: the required reason (1–300) for Reject and Void (danger); errors stay inside.

## ExpenseDeleteDialog.tsx
- `ExpenseDeleteDialog({ expense, onClose, onDeleted? })`: "Delete expense?" with `deleteConsequence` (documents count, audit log); the backend's 403 / 409 inside.

## Tests (`npm test`)
- `period.test.ts`: default year, valid / invalid year and month, whole months with leap years, custom ranges (ordered, incomplete), labels, arrows and limits, Month | Year switch.
- `origin.test.ts`: the crumb and Back for each origin, the fallback, the path.
- `expenseQuery.test.ts`: defaults (this whole year), a month, scope, Portfolio-wide only (Owner vs manager), search / filters / voided / sort / page, custom range, summary query, filter count.
- `form.test.ts`: create body (portfolio-wide, number amount, no amount with hours × rate), changes (empty, category + type, property + unit, cleared fields, money in cents, hours / rate vs amount only, paid on, work type), error routing.
- `hoursRate.test.ts`: the "1.75 h × $30.00 = $52.50" line, rounding half up, missing values.
- `expenseFiles.test.ts`: the multipart body (`data` + each file, no `[]`), 10 per field, 50 MB in total, the file rule, server errors under the named file.
- `catalog.test.ts`, `documentRules.test.ts`, `expenseText.test.ts`: form / filter options, document rules and groups, the delete text, the approval timeline.

Expenses from a maintenance ticket: "Ticket #1025" links in the table, cards and drawer; the edit form shows their property and unit read-only ("Follows ticket #1025"), since they follow the ticket.
