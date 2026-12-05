# src/features/ledger

The lease ledger (lease page, Ledger tab): charges, payments, refunds, voids, re-entries, payment edits and deletes, and adjusted charges. Every change refreshes the rent roll, every lease query (lists, details, ledgers, refunds) and tenants; audited ones also documents and the audit log.

## hooks.ts
- `refreshAfterMoneyChange(qc)`: invalidates `["rent-roll"]`, `["leases"]` and `["tenants"]`. Also used by Run billing now.
- `useLedger(leaseId, { enabled? })`: GET /leases/:id/ledger (key `leaseKeys.ledger(id)`); the lease page turns it off for old leases.
- `ledgerQuery(leaseId)`: the same query options, for a one-off `fetchQuery` (Rent Roll Email reminder).
- `useAddCharge()`: POST /leases/:id/charges. `useRecordPayment()`: POST /leases/:id/payments (`{ leaseId, body, file, category }`; multipart with a file). Never retried by itself and never queued while offline; when the reply is unclear the ledger, rent roll and leases reload. `unclearPayment(err)`: the payment may have been saved although this error came back.
- `useVoidCharge()`, `useVoidPayment()`: POST .../void with `{ reason }` (owner, or a manager with `money.void`).
- `refreshAfterAuditedMoneyChange(qc)`: `refreshAfterMoneyChange` plus every document list (payment and refund files) and the audit log. Used by all the hooks below; on a 409 they reload the money views instead (the screen was out of date).
- `useEditPayment()`: PATCH /leases/:id/payments/:paymentId. `useDeletePayment()`: DELETE it (with its documents). Owner only.
- `useRefunds(leaseId, paymentId)`: GET .../refunds (deductions, reference, notes; the ledger has none of them). `useCreateRefund()`: POST, JSON or multipart with the proof (never retried). `useEditRefund()`: PATCH. `useDeleteRefund()`: DELETE. Owner only.
- `useAdjustCharge()`: POST /leases/:id/charges/:chargeId/adjust `{ amount, reason }` (never retried): `{ voided, replacement }`.

## paymentForm.ts
- `paymentRequest(body, file, category)`: (also the refund POST) JSON, or multipart with a file (`data` with `documentCategory` inside, and `file`). `ReceiptValue`, `receiptCategory(value, options)`: the picked receipt and the category to send (Receipt by default).
- `isUnclearReply(status)` (no answer or 5xx), `isPaymentAnswer(value)`, `findPayment(entries, body, known)` (the sent payment in the reloaded ledger), `UNCLEAR_PAYMENT_MESSAGE`.
- `receiptErrorField(message, status)`: messages that go under the receipt (file, by `isFileError`, or category).
- `PaymentFormValues`; `paymentEditBody(before, values)`: the PATCH body, only the changed fields (cleared reference / notes as null). `paymentEditErrors(values, payment, refunds)`: the amount can't go below what is refunded, the date not after a refund's date.

## paymentActions.ts
- `LedgerRights` (canVoid, canCharge, canPay, canManagePayments), `entryActions(entry, rights, canReenter)`: a row's actions in menu order, `hint` = shown disabled with that hint. Charges: Void, Adjust amount; voided: Re-enter; none on a refund deduction. Payments: none on DEPOSIT; Edit, Refund ("Nothing left to refund." when fully refunded), Void and Delete ("Delete the refunds first." while it has refunds, for managers' Void too); voided: Re-enter, Delete. Refunds: Edit, Delete (Owner).
- `isRefundDeduction(charge)`: a refund deduction's charge, `refundId != null` (decides Void / Adjust amount on live charges). `wasRefundDeduction(charge)`: voided and described "Refund deduction:…" (the API clears `refundId` when the refund is edited or deleted); only hides Re-enter.
- `isDepositPayment`, `hasRefunds`, `leftToRefund`, `refundedNote(entry)` ("Refunded $X"), `DEPOSIT_NOTE` ("Managed from the lease's Deposit screen."), `DELETE_REFUNDS_FIRST`, `NOTHING_LEFT_TO_REFUND`.

## refundForm.ts
The refund form without React. `amount` is what goes back to the tenant (it alone counts against the payment's cap); each deduction is a separate OTHER charge (kept). Balance after = balance + amount + deductions.
- `RefundValues`, `RefundContext` (credit, balance, the payment's amount, refunded amount and date, `editing`), `RefundErrors`, `newRefundDeduction()`.
- `refundDefaults(ctx, payment, saved?)`: new: today, the payment's method (ACH for DEPOSIT), the automatic amount; edit: the saved refund, amount kept.
- `autoAmountCents`, `withAutoAmount`, `changeRefund(values, key, value, ctx)`: the amount follows credit − deductions (never below $0, capped at what is left to refund; empty at $0) until the user types in it.
- `leftToRefundCents`, `deductionsCents`, `balanceAfterCents`, `owesAfterRefund`: the money math in cents (edit counts only the change).
- `refundLine(values)`: "Refund to tenant: $X · Kept: $Y". `creditAfterLine(values, ctx, entries)`: "Credit now $C" and "after this refund $Z" (`balanceValueText`) with its `balanceTone` (deductions count as due on the refund date).
- `refundErrors(values, ctx)`, `hasRefundErrors`: amount above $0 and within what is left, date not before the payment, reference / notes length, up to 20 deductions with description and amount.
- `refundBody(values, forEdit)`: new leaves blanks out; edit sends every field (null clears, deductions replace the list). `refundMessageTarget(message)`: a field, a deduction row by index, or the form (409s as they are).

## adjust.ts
- `adjustErrors(current, amount, reason)`: a different amount above $0, a reason (max 300). `MAX_ADJUST_REASON`.

## proration.ts
- `RentProration`, `rentProration(lease, month)`: covered dates, days, days in month, full and prorated cents (rent x days / days in month, nearest cent, integer math), and whether the month's due date is outside the term. null when the lease covers the whole month.
- `rentDescription(month, proration?)`: "Monthly Rent - October 2026", with " (prorated, Oct 14–Oct 31)" when prorated.

## overdue.ts
- `balanceSplit(entries, balance)`, `BalanceSplit`: cents of the balance that are overdue (charges due before today, UTC) and not due yet (due after today), from the ledger. Payments pay the oldest charges first, so overdue = balance − non-voided charges due today or later (never below 0); not due yet = charges due after today, up to the balance. Stands in for a backend overdue amount (BACKEND REQUEST).

## balance.ts
- `balanceText(value)`: "$1,200.00", or "Credit $150.00" when negative.

## cards.ts
- `groupCardsByMonth(cards)`, `CardMonth`: the ledger cards by `month`, newest month first, the API order inside a month (rent before that month's late fee); charged / paid / remaining per month without voided cards.
- `cardLabel(card, year?)`: "Oct rent", "Oct late fee", "Dec 2025 rent" (year only when it differs), an OTHER charge's description.
- `allocationParts(allocation, cards)`, `allocationText(allocation, cards)`: what a payment paid, "Paid: Oct rent $600.00, Nov rent $600.00 + $50.00 credit"; "Voided: paid nothing"; "Paid ahead: $50.00 credit". `allocationOf(ledger, paymentId)`.
- `creditAmount(summary)`, `balanceOrCreditText(summary)`: the credit from `summary.credit` (never the balance's sign); "Credit $50.00" or the balance.

## ledgerParam.ts
- `useLedgerParams()`: the Ledger tab's view in ?ledger= ("entries" = All entries; By month when missing; not ?view=, which the Rent Roll back link uses), `showPayment(id)` (All entries at ?payment=), `showCard(chargeId)` (By month at ?card=), `focusPayment`, `focusCard`. Replaces the URL and keeps the router state. `entryAnchor`, `cardAnchor`: element ids to scroll to.

## LedgerMonths.tsx
- `LedgerMonths({ ledger, state, empty, error, actionsFor, onShowPayment, focusCard, onOpenDeposit, paymentMenu, paymentNote, refundMenu })`: each "Paid by" line has its payment's ⋮ (`paymentMenu`) and muted note (`paymentNote`: "Refunded $X", or the DEPOSIT note), with the payment's refunds nested under it ("Refund RFD-… · date · method · −$X", each with `refundMenu`). A fully refunded payment pays nothing, so it shows only in All entries. a DEPOSIT payment's "Paid by" line reads "Deposit applied" with a "From deposit settlement" link (`onOpenDeposit`). "By month": one bordered group per month (newest first, full width) with the month and "Charged · Paid · Remaining" (voided charges skipped) in its header, then one full-width row per charge in the API order (rent, late fee, other charges), divided by thin lines. From 48rem of group width (a container query) the rows share fixed columns under a column header, like a spreadsheet: invoice number + type badge | description with "Due …" | Amount | Paid | Remaining (red when overdue) | status badge (StatusBadge rent: Paid, Partial, Unpaid, Overdue, Void) | ⋮. Narrower (phones) a row stacks: number and badges, description, Amount / Paid / Remaining with labels. Under each row a subtle line with the payments applied ("Paid by PMT-… · date · method · amount"; the number opens it in All entries) or "No payment applied yet.". VOID rows are muted and struck through with "Void: {reason}". A credit line on top when `summary.credit` > 0. The row asked for (?card=) is scrolled to and highlighted. Loading, empty and error states.

## LedgerParts.tsx
- `BalanceText({ value, overdue, caption })`: a balance number, bold when owed and danger only with `overdue` (a balance above $0 isn't late: rent is billed up to 28 days early), success "Credit {amount}" when negative; `caption` ("Due Nov 1") under it, right-aligned. The ledger's running balance passes no `overdue`, so it is never red.
- `PaidLine({ allocation, cards, onShowCard })`: a payment's "Paid: …" line; with `onShowCard` each charge is a link to its card in By month.

## LedgerView.tsx
- Since the refunds round: `canManagePayments` (Owner). Every ⋮ comes from `entryActions` (disabled items with their hint): Edit payment (`RecordPaymentModal edit`), Refund payment / Edit refund (`RefundModal`), Void, Delete payment / Delete refund (`LedgerDeleteDialogs`), Adjust amount (`AdjustChargeModal`), Re-enter. REFUND entries are their own rows ("Refund to tenant", "RFD-… · for PMT-…", "−$X" in the Payment column, orange "Refund" badge on phones, paperclip for the proof). Payments show "Refunded $X"; a DEPOSIT payment shows "Managed from the lease's Deposit screen." (for roles that have actions elsewhere). By month gets the same menus.
- `LedgerView({ lease, canVoid, canCharge, canPay, canManagePayments, onOpenDeposit })`: a DEPOSIT payment reads "Deposit applied" with a "From deposit settlement" link (`DepositSettlementLink`, opens the Deposit card) and has no Void and no Re-enter (the API refuses both; the settlement changes it). compact full-width table newest first (date, description + number, method, charge, payment, running balance). The balance cards are tiles on the lease page now. Voided rows are muted with a strikethrough, a "Voided" badge and the reason. Kebab: "Void charge / payment" on live rows (`canVoid`), "Re-enter charge / payment" on voided rows (`canCharge` / `canPay`), which opens Add charge / Record payment prefilled. Loading, error and empty states. On phones a `CardList` of the same entries (not tappable): description or "Payment received", number · date · method, Charge / Payment badge (+ Voided), amount (payments green, voided struck through), Balance after, "Reason: …", same kebab. A payment's paperclip (own column; a "Files" fact on phone cards) shows its `documentCount` and opens `PaymentFilesDrawer`, voided payments too; muted without files and then only with `canPay`. A toggle (`SegmentedControl`, ?ledger=) switches between "By month" (`LedgerMonths`, the default) and "All entries" (this table / cards). Payments show their "Paid: …" line (`PaidLine`); the payment asked for (?payment=, from a card) is scrolled to and outlined. Card kebabs reuse the rows' Void / Re-enter.

## VoidEntryModal.tsx
- `VoidEntryModal`: Modal with the required Reason (trimmed, max 300) and a danger "Void charge" / "Void payment" button. Errors (409 already voided) stay inside. Toast "Charge INV-... voided" with Undo for 10 seconds: re-creates the entry ("Re-entered as INV-..."), errors in a toast.

## AddChargeModal.tsx
- `AddChargeModal({ leaseId, month, onClose })`: loads the lease (usually cached), then Type (Rent, Late fee, Other) with per-type prefills (description, amount, due date = `dayInMonth(month, rentDueDay)` for Rent, else today), Description, Amount, Due date. Sends `periodMonth = month` only for Rent. When the lease starts or ends inside the month, Rent gets a "Prorated: {amount} ({d} of {n} days)" / "Full month: {rent}" choice (prorated by default when the month's due date is outside the term; then due on the later of the start and the 1st). 409 "Rent for ... already exists" shows under Type. Optional `reentry` ({ from, values }): prefilled from a voided charge (a Rent re-entry uses its due date's month), title "Re-enter charge INV-...", toast "Re-entered as INV-...".

## RefundModal.tsx
- `RefundModal({ leaseId, payment, refund?, summary, entries, onClose })`: "Refund payment PMT-…" or "Edit refund RFD-…" (loads GET .../refunds first; skeleton, error with Retry). Amount (follows credit − deductions until typed; help "Left to refund on this payment: $Z"; going over is an error at once), Refund date (today, not before the payment), Method (no DEPOSIT, the payment's by default), Reference, Notes, Deductions ("Add deduction", ✕ removes, max 20), the live box "Refund to tenant: $X · Kept: $Y" and "Credit now $C · after this refund $Z" (coloured), the yellow "After this refund the tenant owes money." when the balance after is above $0, and when creating "Attach proof" (`ReceiptField`, payment categories, multipart). After saving, `BALANCE_OWED_AFTER_REFUND` gives a warning toast. Backend messages go under their field or deduction row; 409s at the top as they are. Buttons: Cancel, Refund payment / Save changes.

## LedgerDeleteDialogs.tsx
- `DeletePaymentDialog({ leaseId, payment, onClose })`: "This deletes the payment and its documents."; toast "Payment PMT-… deleted". `DeleteRefundDialog({ leaseId, refund, onClose })`: "This deletes the refund and its documents, and voids its deduction charges."; toast "Refund RFD-… deleted". Both `ConfirmDialog` with busy and the backend's 409 inside.

## AdjustChargeModal.tsx
- `AdjustChargeModal({ leaseId, charge, onClose })`: Current amount (read-only), New amount, Reason (required, max 300), one call; toast "Charge adjusted" with "INV-old $X → INV-new $Y". 409s show inside as they are.

## RecordPaymentModal.tsx
- Edit mode (`edit: { payment, refunds }`): "Edit payment PMT-…", the same fields prefilled (no receipt: files stay in the Files drawer), "Refunded $X: the amount can't be less." under Amount, `paymentEditErrors` before sending, PATCH with only the changed fields (nothing changed: no request), toast "Payment PMT-… updated", backend errors under fields or at the top. Buttons: Cancel, Save changes.
- `RecordPaymentModal({ targets, presetLeaseId, onClose })`: Tenant (searchable `Combobox` over name, unit, property and lease number; or read-only when preset) with "Balance due" help, Amount (prefilled with the balance, and checked again when a tenant fills it) with a live note (open / in full / credit), Payment date (today), Method (ACH default), Reference (hint "Transaction ID (optional)" for Venmo and Zelle), Notes. Overpayment allowed. Optional `reentry` ({ from, values }): prefilled from a voided payment with the re-entry note, title "Re-enter payment PMT-...", toast "Re-entered as PMT-...". Optional receipt (`ReceiptField`) in the same request; toast "… with receipt". Locked and not closable while sending. After an unclear reply it stays locked until the ledger has been reloaded, then offers Open ledger (`onOpenLedger`, else the lease page) and Try again / Record again anyway. Under Amount: "Don't record security deposits here: they would pay rent." (a hint, never blocking).
- `PaymentTarget`: one choosable lease (`leaseId`, `label`, `unitNumber`, `balance`).

## ReceiptField.tsx
- `ReceiptField({ value, onChange, errors, onErrors, disabled, label })`: "Attach receipt" (or `label`, "Attach proof" on a refund): one optional file, then its type (the API's payment categories). `ReceiptErrors`.

## UnclearPayment.tsx
- `UnclearPayment({ state })`: "We didn't get an answer..." and what the reloaded ledger says. `UnclearState`: checking, failed, missing, found.

## PaymentFilesDrawer.tsx
- `PaymentFilesDrawer({ leaseId, entry, allocation, cards, paymentNumber, onClose })`: a REFUND entry opens "Refund proof" (its own list, Owner adds and deletes, "for PMT-…" in the header). Otherwise one payment's files: the `DocumentsPanel` in an lg drawer (number, amount, method, date; Voided badge). Opened from the ledger. The header adds what the payment paid (`allocationText`).

## reenter.ts
Voids stay permanent; a re-entry is a new entry with a new number. Plain functions, so the toast's Undo works after the void modal closed.
- `reentryNote(number, notes)`: "Re-entered after an accidental void of PMT-...", plus the original notes when both fit in 1000 characters.
- `PaymentPrefill`, `ChargePrefill`: modal prefill values.
- `paymentPrefill(payment)`: payment values with the re-entry note. `prefillFromEntry(entry)`: a voided ledger row's prefill (Rent: `periodMonth` = due date's month); null for a DEPOSIT payment.
- `reenterPayment(qc, voided)`, `reenterCharge(qc, voided)`: Undo; POST the same values from the void response, then `refreshAfterMoneyChange(qc)`.

## targets.ts
- `leasePaymentTarget(lease, balance)`: the one Record payment target on the lease page.

## Tests (`npm test`)
- `cards.test.ts`: grouping by month (newest first, API order inside, totals without voided cards), card labels, the "Paid: …" text (credit, voided, unknown charge) and the credit from `summary.credit`.
- `proration.test.ts`: `rentProration` (start / end / both inside the month, leap February, half-cent rounding, due date in or outside the term, null cases) and `rentDescription`.
- `paymentForm.test.ts`: the request with and without a file, the default category, unclear replies, finding the payment in the ledger, receipt errors.
- `balance.test.ts`: `balanceText` (owed, zero, credit).
- `reenter.test.ts`: a voided payment re-enters with its method; a DEPOSIT payment never does.
- `paymentActions.test.ts`: the menus for Owner and managers (no Edit / Refund / Delete), DEPOSIT payments (none), voided payments, payments with refunds (Void and Delete disabled with the hint), fully refunded ones, refund rows, charges, refund deduction charges (no Void / Adjust), voided former deductions (no Re-enter), and both helpers on an inline slice of api-samples/ledger-refund.json.
- `refundForm.test.ts` (fixtures: slices of api-samples refunds.json / refund-409-over.json): the default amount (credit, capped, empty at $0, following deductions until typed), the docs' 900 + 100 = balance 0.00 example, owes money, edit counts only the change, the credit line and its colour, the checks, the bodies, where backend messages go, and that 409s show as they are.
- `adjust.test.ts`: the Adjust amount checks (api-samples charge-adjusted.json values).
- `paymentForm.test.ts` also: the edit PATCH body (changed fields only) and the edit checks.
- `overdue.test.ts`: `balanceSplit` (rent billed early, overdue + not due, partly paid, due today, voided, credit, cap at the balance).
