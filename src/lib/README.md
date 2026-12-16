# src/lib

Plain TypeScript helpers with no UI: env, Firebase, the API client, labels, form and table helpers, and the design system's `cn` and `format` helpers.

## env.ts
- `env`: typed, trimmed values of the 5 `VITE_*` variables (API URL without trailing slash).
- `missingEnv`: names of missing or empty variables; `main.tsx` shows them on the page.
- `Env`: type of `env`.

## firebase.ts
- `app`: the Firebase app from env.
- `auth`: Firebase Auth instance.
- `authReady`: promise that resolves with the user (or null) once Firebase has restored the session. Await it before reading `auth.currentUser`.

## api.ts
- `apiFetch<T>(path, { method, body, query, signal })`: calls `VITE_API_URL + path`, adds `Authorization: Bearer <token>` when signed in, sends `body` as JSON, builds the query string (skips undefined, null, ""), returns `undefined` for 204 or empty bodies.
- `form` option (FormData): sent as multipart/form-data with no Content-Type set by hand (the browser adds the boundary); used for document uploads and the property photo. Errors (400, 403, 404, 409, 413, 415) are `ApiError`s like any other.
- `ApiError`: thrown on error responses: `status`, `messages: string[]` (backend message is a string or an array), `error`, `code` (only on the 6 auth errors, e.g. `INVALID_TOKEN`, `FORBIDDEN_PERMISSION`; switch on it, never on message text). `status` 0 means the server could not be reached. `details`: the whole JSON error body (409 `TENANT_EMAIL_EXISTS` has `tenant` and `newTenantIndex`).
- `errorText(err)`: one display text for any error.
- Friendly texts instead of the backend's: `OFFLINE_MESSAGE` (status 0: server unreachable, or Firebase `auth/network-request-failed` while getting the token), `SERVER_ERROR_MESSAGE` (any 5xx), `FORBIDDEN_MESSAGE` (403 `FORBIDDEN_ROLE`). Other errors keep the backend message, so 403 `FORBIDDEN_PERMISSION` says which switch to ask the owner for.
- `ApiFetchOptions`: options type.
- Waking server: a 502/503/504, an HTML page or a network error is retried with backoff for up to 90 seconds (GET always; writes only on 502, 503 or the HTML page, which never reached the API), then fails with status 0 `OFFLINE_MESSAGE`. Our own answers (2xx, 4xx, 500 JSON) return at once. A signal abort stops the wait. `retry: false` (payments only) turns that off; the host's HTML page then fails like a network error, never as an answer.
- `apiFetchBlob(path, options)`: same token and errors as `apiFetch`, for endpoints that answer with a file (lease and template PDFs). Checks `res.ok` first (errors are JSON and throw `ApiError`), then returns `{ blob, filename }` (filename from `Content-Disposition`, null when missing). `ApiBlob`: its type.

## scrollbarWidth.ts
- `measureScrollbarWidth(doc)`: the classic scrollbar width in px (0 with overlay scrollbars).
- `setScrollbarWidthVar(doc)`: sets it on `<html>` as `--scrollbar-width`; `main.tsx` calls it once. theme.css uses it so modals and drawers don't move the page (with `scrollbar-gutter: stable`).
- `scrollbarWidth.test.ts`: classic and overlay scrollbars (fake document), probe removed, variable set.

## serverWake.ts
Cold start on free hosting (the API server sleeps when idle and takes up to a minute to wake).
- `wakingKind(status, contentType)`: "gateway" for 502/503/504, "html" for an HTML page (the host's waking page), null for our own answers. `WakingKind`: its type.
- `canRetryWaking(method, failure, status)`: GET retries every waking failure and network errors; writes only 502, 503 and the HTML page.
- `wakeDelay(attempt)`: 1s, 2s, 4s, then 5s between tries. `WAKE_LIMIT_MS` (90 s): when apiFetch gives up. `SLOW_AFTER_MS` (4 s).
- `trackRequest()`: used by apiFetch; a request counts as "waking" after 4 s while no request has answered yet, or at once on a waking response. `WakeTracker`: its type.
- `useServerWaking()`: true while any request waits on a sleeping server.
- `pingHealth()`: fire-and-forget GET /health (no auth, result ignored); `main.tsx` calls it on load so the server wakes while the user signs in.

## pdf.ts
- `filenameFromDisposition(header)`: the filename in a Content-Disposition header (`filename*=UTF-8''…` decoded first, then `filename="…"` or bare); null when missing.
- `openPdfInNewTab(load)`: opens a tab right away (inside the click, so it isn't blocked as a pop-up) showing "Loading PDF...", then points it at the blob from `load`; on failure closes it and rethrows. The object URL is freed after a minute.
- `saveBlob(blob, filename)`: downloads a blob with a temporary `<a download>`, then frees the object URL.

## useDocumentTitle.ts
- `useDocumentTitle(title)`: sets the browser tab to "<title> · PropertyOS".

## format.ts (design system file, adapted to our API)
- `formatCurrency(value)`: "1200.00" -> "$1,200.00", "-150.00" -> "-$150.00"; empty -> "-". Numbers still work.
- `formatCurrencyTick(value)`: chart axis ticks only, the full amount without ".00" ("$2,750,000"). Money is never shortened with K or M.
- `formatPercent(value, digits)`: "94.2%", accepts strings.
- `toCents(value)`: money string -> integer cents with no float math. Do all sums and comparisons in cents.
- `centsToAmount(cents)`: cents -> number with max 2 decimals, for sending to the API.
- `parseDateOnly(value)`: the one parser for date-only values: exactly "YYYY-MM-DD" and a real calendar day -> `{ y, m, d }`, else null. Never throws, no time zone. `Ymd`: its type.
- `formatDate(date)`: "Nov 1, 2026" from a date-only "YYYY-MM-DD" (via `parseDateOnly`) or a Date (its local day). Invalid or a full timestamp -> "-". Never uses `new Date("YYYY-MM-DD")`.
- `formatTimestampDate(ts)`: "Oct 12, 2026", the LOCAL day of an ISO timestamp (createdAt, updatedAt, voidedAt). Invalid -> "-".
- `formatRelative(date)`: "2h ago"; only for full timestamps like createdAt.
- `leaseCountdown(end)`: "Expires in 23 days" + tone, counted in calendar days.
- `todayISO()` / `currentMonth()`: local "YYYY-MM-DD" / "YYYY-MM" (not UTC).
- `todayUTC()`: UTC "YYYY-MM-DD" from the UTC parts, the backend's "today" (overdue, endingSoon).
- `daysUntil(date)`: calendar days from local today to a "YYYY-MM-DD" date (negative in the past, null if invalid).
- `daysSince(date)`: local calendar days since a past date, at least 1. The one count for "{n} days overdue" (Rent Roll, Dashboard, reminder email) and "Ended n days ago".
- `addMonthsISO(date, n)`: "YYYY-MM-DD" + n months on year/month/day numbers; the day is clamped to the month's last day.
- `addDaysISO(date, n)`: "YYYY-MM-DD" + n days (no time zone math).
- `formatShortDate(date)`: "Oct 14" (no year) for captions.
- `ordinal(n)`: "1st", "2nd", "3rd", "31st".
- `isMonth(value)`: true for a valid "YYYY-MM".
- `currentMonthUTC()`: UTC "YYYY-MM", the backend's default month (Rent Roll, billing).
- `formatMonth(month)`: "2026-10" -> "October 2026".
- `addMonthsYM(month, n)`: "YYYY-MM" + n months on numbers (no Date math).
- `dayInMonth(month, day)`: day of a "YYYY-MM" month, clamped to its last day ("2026-02", 31 -> "2026-02-28").
- `initials(name)`: "Jordan Blake" -> "JB".
- `EMPTY`: "-". `MoneyInput`: money input type.

## contact.ts
Links that open the user's own phone and email apps (no backend).
- `firstName(fullName)`: "Grace Carter" -> "Grace".
- `telHref(phone)`: tel: link with digits only; 10 digits get +1, 11 starting with 1 get +, a leading + is kept. null without digits.
- `mailtoHref({ to, cc, subject, body })`: encoded mailto: link; CC, subject and body are optional and left out when empty (plain "mailto:a%40b.com"). null without a To address.

## clipboard.ts
- `copyText(text, anchor?)`: copies text and resolves true / false, never throws. Uses the Clipboard API on https and localhost; on plain http (phone over Wi-Fi) falls back to a hidden textarea + `execCommand("copy")`, placed inside the open dialog of `anchor` (Radix focus trap) and focus restored after.

## cn.ts (design system file)
- `cn(...classes)`: merges Tailwind class lists (clsx + tailwind-merge).

## labels.ts
- One `...Labels` map per enum in ../property-os-api/docs/frontend-handoff/API.md section 2 (`propertyTypeLabels`, `unitTypeLabels` "1 bed", `paymentMethodLabels` "ACH bank transfer" (the API's order, Other last), `chargeTypeLabels`, `rentStatusLabels`, `priorityLabels`, `ticketStatusLabels` (flow order), ...). Status labels come from the design system `statusLabel`.
- `labelOptions(labels)`: `[{ value, label }]` for a Select.
- `paymentMethodLabel(method)`: how a method is shown ("Deposit applied" for the system-only DEPOSIT); an unknown value gets a readable fallback. `paymentMethodLabels` lists only the 7 methods a user can pick, so no select ever offers DEPOSIT. `readableValue(value)`: "APPLE_PAY" -> "Apple pay". `referenceHint(method)`: "Transaction ID (optional)" for Venmo and Zelle.
- `plural(count, singular, plural?)`: "1 unit" / "3 units".
- `unitLabel(unitNumber)`: how a unit is named everywhere: "Unit " only when the number starts with a digit ("2" -> "Unit 2", "4B" -> "Unit 4B"); otherwise as entered ("Unit 1", "UNIT 1", "House", "Office"), so nothing reads "Unit Unit 1".
- `unitBedsBaths(unitType, bathrooms)`: "2 beds · 1 bath", "Studio", or "3 beds" when bathrooms is null. How a unit's layout reads everywhere.

## files.ts
- `FileRule`: allowed types (MIME and extensions), inclusive byte limit and the words for messages; `byExtension`: the extension decides. `DOCUMENT_RULE` (PDF, images with WebP, GIF and HEIC, Word, Excel, OpenDocument, CSV, TXT, RTF; 20 MB; by extension), `DOCUMENT_HINT` (the hint under every document upload box), `PHOTO_RULE` (JPEG, PNG, WebP, 5 MB).
- `checkFile(file, rule)`: null or a message (wrong type; empty; too large). Documents: a listed extension is enough, whatever the browser's type; without one only a PDF or image type passes. Photo: the browser's type, or the extension when it has none. The backend checks the real content again (415).
- `acceptOf(rule)`: the file input `accept` value (documents: extensions only). `extensionOf(name)`: "Scan.JPG" -> "jpg". `formatFileSize(bytes)`: "980 B", "482 KB", "2.3 MB".

## useIsMobile.ts
- `useIsMobile()`: true under 768px (Tailwind `md`), read synchronously from `matchMedia` and updated on resize. List components render `CardList` instead of `DataTable` when true, and pages show the Filters sheet instead of the toolbar controls.

## useStoredView.ts
- `useStoredView(key, values, fallback)`: a view choice ("cards" / "table") kept in localStorage; falls back to `fallback` when storage is blocked or the saved value is unknown. Used by Properties and Tenants.

## sort.ts
- `compareNatural(a, b)`: numeric-aware, case-insensitive compare ("2" before "10"). Used for every unit number sort and by `useClientTable` text columns.

## forms.ts
- `applyServerError(setError, error, fieldNames)`: backend messages starting with a field name go under that field; returns the others for an InlineError at the top. Works with string or array messages.
- `applyServerErrorBy(setError, error, fieldOf)`: the same, but `fieldOf(message)` picks the field or null (messages that don't start with a field name, e.g. a 409 under Name).

## useClientTable.ts
- `useClientTable({ rows, searchText, initialFilters, matchFilters, filterValues, sorts, initialSort, pageSize, inUrl })`: search, filters, sort (text / number / money via `toCents` / "YYYY-MM-DD" date) and 25-row pages on the client. With `inUrl` (list pages) the state lives in the URL query, every change replaces the history entry without a scroll jump, and the search reaches the URL after 300 ms; without it, in memory (a table inside a page). Back to page 1 on search or filter change. `setPage` scrolls the `listId` element's top into view when it is off screen. Returns `pageRows`, `showPagination`, `summary`, `clearFilters`, `resetFilters` (filters only, keeps the search), `isFiltered`, `activeFilterCount` (filters not at their start value), `listId`... `sectionPageKeys`: page keys of sections that page on their own, dropped on a search or filter change.
- `scrollToList(id)`: scrolls a list's top back into view when it is off screen (after a page change).

## useSectionPage.ts
- `useSectionPage(rows, pageKey, pageSize?)`: pages for one section of a page whose sections share one `useClientTable` (the Leases page: Current `page`, Archive `archivePage`); the page is in the URL under `pageKey`. Returns `pageRows`, `page`, `pageCount`, `total`, `showPagination`, `summary`, `setPage`, `listId`.

## useServerTable.ts
- `useServerTable({ initialFilters, filterValues, sortKeys, initialSort })`: list state for a paginated API (Expenses). Same URL keys as `useClientTable` (`?q=&{filter}=&sort=&page=`, replace without a scroll jump); the box shows `search` at once and `savedSearch` (send this) follows after 300 ms. `setFilter` / `setFilters` / `clearFilters` / `resetFilters` go back to page 1; `setPage` scrolls the `listId` element into view. The page builds the request; rows and page count come from the answer.
- `serverPageSummary(page, pageSize, totalItems)`: "26–50 of 312".

## tableParams.ts
- `readTableParams(params, defaults)`: a table's state from query params (`q`, filter keys, `sort=key-asc|desc`, `page`); missing or invalid values fall back to the defaults.
- `writeTableParams(params, state, defaults)`: sets those keys, leaving out defaults and keeping other keys (e.g. `month`).
- `readPage(params, key?)`: the page number under a key; 1 when missing or invalid.
- `FilterValues`: allowed values per filter, a list or a check returning true / false / undefined (undefined = data still loading, keep the value).
- `SEARCH_KEY`, `SORT_KEY`, `PAGE_KEY`, `TableParams`, `TableDefaults`.
- `SortKind`, `SortColumn`: sort column types.

## sidebarPref.ts
- `readSidebarCollapsed(storage?)`: the desktop menu's saved choice (localStorage `propos.sidebar.collapsed`); only "1" is collapsed, so nothing saved, garbage or a storage error means expanded.
- `writeSidebarCollapsed(collapsed, storage?)`: saves "1" / "0"; storage errors are ignored. `SIDEBAR_COLLAPSED_KEY`: the key.

## fullscreen.ts
- `enterBrowserFullscreen(target?, doc?)`: asks for browser full screen (default the document element, navigation UI hidden); `"browser"`, or `"window"` when unsupported or refused. Never throws.
- `exitBrowserFullscreen(doc?)`: leaves it only when something is in full screen; never throws.
- `leftBrowserFullscreen(mode, doc?)`: on `fullscreenchange`, true when we were in browser full screen and the browser has left it.
- `FullscreenMode`, `FullscreenDoc`, `FullscreenTarget`: types.

## groupAccent.ts
- `accentOrderOf(properties)`: property id → position in the full property list sorted by name A→Z (like the API's group order), then id (independent of filters).
- `groupAccent(id, order?)`: `{ slot, color, barClass }` from the 5 design system group accents (`var(--group-1…5)`, never a status colour): position mod 5, so properties next to each other on screen always differ (adding a property may shift the ones after it); an id not in `order` falls back to `hashId`. `barClass`: a 4px left bar for cards.
- `hashId(id)`: FNV-1a 32-bit, the stable fallback. `GROUP_ACCENT_COUNT` (5), `AccentOrder`, `GroupAccent`: types.

## textMatch.ts
- `foldText(text)`: lower case, no accents, no punctuation, single spaces.
- `matchesQuery(query, texts)`: every typed word is somewhere in the texts, after folding both ("chamara" finds "Cha'Mara"); nothing typed matches everything. Used by the design system's `Combobox`.

## comboboxKeys.ts
- `isMoveKey(key)`, `moveActive(key, active, count)`: the Combobox highlight after ↓ ↑ (wrap) Home End. `initialActive(typed, count, selectedIndex)`: the first match while typing, else the chosen option or none. `ComboboxMoveKey`: type.

## Tests (`npm test`)
- `labels.test.ts`: `unitLabel`; the payment methods match the API's list and order, their labels and fallback, the transaction ID hint.
- `textMatch.test.ts`: case, accents, punctuation, several words, unit / property / lease number, empty query.
- `comboboxKeys.test.ts`: moving, wrapping, Home / End, no options, the first highlight.
- `groupAccent.test.ts`: order by name A→Z ignoring case, then id (any input order; "746 …" before "8 …" like the API), 5 properties all different, neighbours in display order differ and the 6th wraps, the filter doesn't change a colour, the hash fallback; the palette (light and dark) is saturated and at least 30° of hue from the Paid, Overdue / Unpaid and Partial colours.
- `sidebarPref.test.ts`: expanded by default, a saved choice, garbage, storage that throws on read and write, missing storage.
- `fullscreen.test.ts`: request succeeds / refused / unsupported (not called), exit only when in full screen and never throws, the left-full-screen check (browser vs in-app only).
- `format.test.ts`: money (`toCents`, `centsToAmount`, `formatCurrency`, `formatCurrencyTick`, `formatPercent`) and dates (`parseDateOnly`, `formatDate`, `formatTimestampDate`, today / UTC today, `daysUntil`, `daysSince`, month helpers), in UTC and America/New_York with a fake "now".
- `contact.test.ts`: `telHref`, `mailtoHref` (encoding, optional parts), `firstName`.
- `clipboard.test.ts`: `copyText` on the Clipboard API path and that it never throws.
- `tableParams.test.ts`: reading and writing list state in the URL, fallbacks and round trip.
- `pdf.test.ts`: `filenameFromDisposition` (quoted, bare, `filename*`, bad escape, missing).
- `files.test.ts`: `checkFile` (exactly 20 MB passes, one byte more fails, empty, wrong type, every document extension with an empty or odd MIME type, the photo rule), `formatFileSize`, `acceptOf`.
