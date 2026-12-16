# src/types

TypeScript types for API responses. Each one is copied from ../property-os-api/docs/frontend-handoff/API.md section 4. ../property-os-api/docs/frontend-handoff/api-samples does not exist yet (samples come later from the backend's capture script): when they arrive, check these types against them. No logic here.

## auth.ts
- `UserRole`: `OWNER | PROPERTY_MANAGER | TENANT`.
- `Me`: the AuthUser returned by GET /auth/me (`phone` can be null; `firebaseUid` is never returned; `permissions`: every key for OWNER, the granted keys for a manager, `[]` for TENANT).
- `PermissionCatalogItem`: one GET /settings/permissions item (`key`, `label`, `group`, `default`).
- `AuthErrorCode`: the values of `ApiError.code`: the 6 auth errors (`FORBIDDEN_PERMISSION` included) plus `REGISTRATION_NOT_ALLOWED` and `OWNER_ALREADY_EXISTS` (POST /auth/register only; the admin portal never calls it).

## property.ts
- `PropertyType`: `RESIDENTIAL | COMMERCIAL | MIXED_USE`.
- `Property`: every Property endpoint (`purchasePrice`, `currentValue`, `currentValueAsOf`, `annualPropertyTax` and the computed `valueChange`, `valueChangePercent`, `valuePerSqft` are Owner only: null for a manager; `purchaseDate` is the closing date; every detail field may be null; `unitCount`, `occupiedUnitCount`, `managers`, `photoUrl` signed cover photo link or null: use it straight in `<img src>`, it changes hourly, never save it).
- `PropertyManagerRef`: `{ id, name }`, one embedded manager (no email).
- `PropertyCreateBody`: POST /properties body. `PropertyUpdateBody`: PATCH body (any subset; null clears `description`, a detail or a money field). Both are built from `PropertyDetailFields` and `PropertyMoneyFields` (Owner only: a manager must leave the keys out).
- `BuildingType`: one GET /properties/building-types item. `PropertyValueSummary`: GET /properties/value-summary.

## manager.ts
- `ManagerSummary`: `{ id, email, name }` (property managers list, assign / unassign answers).
- `ManagerListItem`: `ManagerSummary` + `assignedPropertyCount` (GET /managers).
- `ManagerAccess`: GET / PUT /managers/:userId/access (`userId`, `permissions`, `propertyIds`). `ManagerAccessBody`: the PUT body (both full lists).

## unit.ts
- `UnitType`, `UnitStatus`: unit enums.
- `Unit`: one row from GET /units (`monthlyRent` is a money string like "1200.00" or null = not set, `floorArea` a number or null).
- `UnitCreateBody`: POST /units body (never `OCCUPIED`). `UnitUpdateBody`: PATCH body (no `propertyId`; `floorArea`, `monthlyRent`, `floor`, `bathrooms`, `description` may be null).

## tenant.ts
- `TenantType`, `ContactMethod`: tenant enums.
- `Tenant`: POST / PATCH answer (no `createdBy`; `moveInDate` is a "YYYY-MM-DD" date or null).
- `TenantCreatedBy`, `TenantDetail`: GET /tenants/:id (with `idNumber` and `createdBy`).
- `TenantListItem`: one row of GET /tenants (no `idNumber`). `email` and `phone` are null when the tenant has none.
- `TenantCreateBody`: POST body. `TenantUpdateBody`: PATCH body (`idNumber`, `address`, `moveInDate`, `notes` may be null).

## document.ts
- `DocumentOwner`: `leases | tenants | units | properties | payments | refunds | expenses`. `DocumentRef`: one record with documents (a payment with its `leaseId`; a refund with its `leaseId` and `paymentId`). `DocumentCategoryOption` (`{ value, label }`) and `DocumentCategories` (GET /documents/categories: `{ lease, tenant, unit, property, payment, expense }`, singular keys, each list in display order). `Document.category` is a plain string (the lists come from the API, never hard-coded). `ListedDocument`: a listed document, with its `source` (`DocumentSource`) in a unit's list.
- `Document`: one uploaded file (`name`, `category`, `contentType`, `sizeBytes`, `uploadedBy { id, email }`, `createdAt`, `paymentId` / `paymentNumber` on a payment's file, else null; `refundId` / `refundNumber` on a refund's proof; `expenseId` on an expense's). `DocumentContentType`.
- `DocumentDownload`: `{ url, expiresAt }`, a 5-minute signed link; open it at once, never store it.

## lease.ts
- `LeaseStatus`, `SignatureStatus`, `PaymentFrequency`: lease enums.
- `LeaseTenant`: one tenant on a lease (`isPrimary`; `email` null = none).
- `Lease`: one row from GET /leases (dates "YYYY-MM-DD", money strings with 2 decimals, `tenants` primary first then by name, `endingSoon`, `balance`, `templateVersionId`, `template`, `isHistorical` true for an old (history-only) lease, `endedOn` the day it actually ended or null, `cancelledOn` set when it was ended before it started, `petDeposit` optional money, `depositStatus` HELD / PARTIALLY_RETURNED / RETURNED / KEPT or null, `additionalTerms` Markdown or null, only in the detail and write responses (undefined on list rows), `warnings` always, `[]` when none).
- `LeaseWarning`: `{ code, message }`, a non-blocking warning (today TOTAL_DEPOSIT_EXCEEDS_RENT).
- `LeaseTemplateRef`: the lease's embedded template `{ id, name, version, archived }`; `version` is the pinned one.
- `LeaseCreateBody`: POST /leases body (only `unitId` required; `status` DRAFT or ACTIVE). `LeaseUpdateBody`: PATCH body (never `status`; dates, rent, deposit, rentDueDay, notes, primaryTenantId, templateId may be null; `endedOn` only on a closed lease). Both take `templateId`. `LeaseEndBody`: `{ status?: ENDED | TERMINATED, endedOn?, voidChargesAfterEnd?, deposit? }`; `LeaseEnded`: its answer (the lease plus `voidedCharges` and `depositSettlement` when asked). Create, PATCH and history bodies take `petDeposit` (PATCH: null clears it). Create and PATCH take `additionalTerms` (PATCH: null clears it).
- `LeaseHistoryBody`: POST /leases/history `data` (unit, start, end, at least one tenant and exactly one primary; `newTenants` are `NewLeaseTenant`s). `OldLeaseCreated`: its answer (the lease plus `document` or null).

## deposit.ts
- `DepositStatus`, `DepositDeduction`, `DepositSettlement`, `DepositResponse`: GET / PUT /leases/:id/deposit (total held, tracked, status, open balance, `maxApplicable`, `appliedExceedsBalance`, refund proof `documentCount`, the saved settlement and `suggested`).
- `DepositBody`: the PUT body (also `deposit` on POST /leases/:id/end).
- `EndPreview`, `EndPreviewCharge`: GET /leases/:id/end-preview (`chargesToVoid`, `otherChargesAfterEnd`, balance now / after the voids, the deposit).
- `VoidedCharge`, `VoidAfterEndResult`: POST /leases/:id/void-charges-after-end answer (and `voidedCharges` on /end).

## leaseTemplate.ts
- `LeaseTemplateListItem`: one row of GET /lease-templates (`defaultTermMonths`, `isDefault`, `archivedAt`, `currentVersion`, `leaseCount`).
- `LeaseTemplateDetail`: GET /lease-templates/:id and every template write (adds `currentVersionId`, `body` in Markdown, `versions` newest first).
- `LeaseTemplateVersionSummary`: one history entry (`version`, `createdAt`, `createdBy`, `leaseCount`). `LeaseTemplateVersion`: one version with its `body`.
- `MergeField`: one GET /lease-templates/merge-fields item (`key`, `group`, `label`, `kind`, `block`, `sample`). `MergeFieldKind`: `text` (inside a sentence) | `block` (lease.additionalTerms) | `pageBreak`; block and pageBreak go on their own line.
- `LeaseTemplateCreateBody`: POST body. `LeaseTemplateUpdateBody`: PATCH body (details only; `description`, `defaultTermMonths` may be null).

## billing.ts
- `BillingSettings`: GET / PATCH /settings/billing (`billingLeadDays`, 1–28).
- `BillingRunResponse`, `BilledCharge`: POST /settings/billing/run (run day, bill-through date, created count, skipped counts, the created charges).

## ledger.ts
- `ChargeType`, `PaymentMethod`, `LedgerEntryKind`: money enums. `PaymentMethod` includes the system-only `DEPOSIT`; `SelectablePaymentMethod` is the 7 a user can pick (every Method select and request body).
- `Charge`, `Payment`: POST charge / payment answers (money strings, "YYYY-MM-DD" dates, void fields). `Charge.createdById` / `createdBy` are null on rent billed automatically (show "Auto-billed"). `Payment.documentCount`: its files. `PaymentRecorded`: the POST answer, with `document` or null.
- `LedgerEntry`, `LedgerResponse`: GET /leases/:id/ledger (entries oldest first; `runningBalance` may be negative; summary with balance, totals, monthly rent). `documentCount`: a payment's files, null on charges. Also `cards` (`LedgerCard`, `LedgerCardStatus`, `LedgerCardPayment`: one per charge, FIFO, calculated on every read), `paymentAllocations` (`LedgerPaymentAllocation`) and `summary.credit`.
- `ChargeCreateBody` (`periodMonth` only on RENT), `PaymentCreateBody`, `VoidBody` (`reason`): request bodies. `PaymentCreateBody.documentCategory`: only with a file.
- Refunds: `Payment` has `refundedAmount`, `netAmount` (what counts in balances) and `refundCount`. `LedgerEntryKind` adds `REFUND` (own rows on `refundedOn`, `paymentId` set); PAYMENT entries and allocations carry `refundedAmount` / `netAmount`; `LedgerRefund` lists a payment's refunds under cards and allocations. `summary.totalPaid` is net, with `totalPaidGross`, `totalRefunded`, `totalPaidNet`. `Charge`, `LedgerCard` and `LedgerEntry` carry `refundId` / `refundNumber`: set only on a refund deduction's charge (null on payments, refunds, other charges, and on a voided deduction whose refund was edited or deleted).
- `Refund`, `RefundDeduction`, `RefundSaved` (POST / PATCH answer: `warnings`, POST also `document`), `RefundBody`, `BALANCE_OWED_AFTER_REFUND`; `PaymentEditBody` (PATCH, null clears reference / notes); `ChargeAdjustBody`, `ChargeAdjusted` (`{ voided, replacement }`).

## rentRoll.ts
- `RentRollStatus`: `PAID | PARTIAL | UNPAID | OVERDUE | NOT_BILLED`.
- `RentRollRow`, `RentRollResponse`: GET /rent-roll (rows with `openingBalance`, `charged`, `paid`, `balance`, plus a summary that ignores status and search). Rows and yearly cells (`RentRollYearCell`) also carry `rentPaid` (applied to the month's charges, whenever paid) and `remaining`; `paid` is the cash received in the month net of its refunds, with `paidGross` and `refunded`; the summary's `collected` is net too, with `collectedGross` and `refunded`. The summary also has `petDepositsHeld` and `depositApplied`; `RentRollYearLease` has `endedOn`, `cancelledOn` and `petDeposit`.
- `RentRollYearResponse` (GET /rent-roll/year): a union told apart by `rowsBy` (`RentRollYearRowsBy`): `"unit"` with `RentRollYearUnitRow`s, `"lease"` with `RentRollYearLeaseRow`s (one per lease plus VACANT_UNIT rows; plain `RentRollYearCell`s, no `leases`). `RentRollYearRow` is either. `RentRollYearUnitRow`, one per unit (`kind` LEASE / VACANT_UNIT, `unit` with market `monthlyRent`, the current `lease` or null, `leases` = `RentRollYearUnitLease`s of the year with `monthsCovered`, 12 merged `RentRollYearUnitCell`s (a `RentRollYearCell` plus `leaseIds` / `leaseId`), totals, `lateFees`, `vacantMonths`, `daysToLeaseEnd`, `renewalAlert`, `nextLease`), `RentRollYearTotals` (per property and grand; `totalPaid` net, plus `totalPaidGross` / `totalRefunded`, also on rows), `availableYears`. Cell status `RentRollYearCellStatus` adds `FUTURE | VACANT | OUTSIDE_LEASE`; `RenewalAlert` is `ENDED | ENDS_SOON`.

## vendor.ts
- `VendorRateUnit` (`HOUR | VISIT | MONTH | JOB`), `VendorInsuranceStatus` (`NONE | EXPIRED | EXPIRING | VALID`, computed by the server).
- `Vendor`: GET /vendors rows, GET /vendors/:id and every vendor write (`rateAmount` money string with `rateUnit`, `insuranceExpiresOn` "YYYY-MM-DD", `archivedAt`, `expenseCount`, ticket stats `rating` (1 decimal or null), `ratingCount`, `jobsCount`, `activeTickets`, `createdBy`).
- `VendorTrade`: one GET /vendors/trades item (`key`, `label`).
- `VendorCreateBody`, `VendorUpdateBody`: request bodies (`rateAmount` is a number; PATCH clears with null, except name and trade).

## expense.ts
- `ExpenseType` (a type key string from GET /expenses/types), `ExpenseStatus` (`PENDING_APPROVAL | APPROVED | REJECTED`; voiding is the `voided` flag).
- `Expense`: one expense (money string `amount`, "YYYY-MM-DD" `date`, `property` / `unit` / `vendor` refs or null (no property = portfolio-wide), `maintenanceTicket` (`{ id, ticketNumber, title }` or null: recorded by a ticket's resolve), `categoryLabel`, `typeLabel`, `taxDeductible`, `workType`, `hours` / `hourlyRate` strings or null, `paidOn` or null (unpaid), `documentCount`, approved / rejected / voided by and at, `rejectionReason`, `voidReason`, `allowedActions` for the caller). `ExpenseCreated`: POST /expenses' answer (the expense with its `documents`).
- `ExpenseAllowedActions`: `{ edit, approve, reject, void, delete }`.
- `ExpenseList`: GET /expenses page (`items`, `page`, `pageSize`, `totalItems`, `totalPages`, `totals` over every matching row).
- `ExpenseSummary`, `CategoryTotal`, `TypeTotal`: GET /expenses/summary (total, previous period, `changePercent` or null, `averageMonthly` (null with no month) over `averageMonths` (up to today), largest category, pending ignoring dates, `deductibleTotal` / `nonDeductibleTotal`, by category and by type, each with its label).
- `ExpenseCategoryItem` (`key`, `label`, `defaultType`, `builtIn`, `archived`, `expenseCount`), `ExpenseTypeItem` (same with `taxDeductible`), `WorkTypeItem`: the list items. `ExpenseListKind` (`categories | types`), `ExpenseCategoryBody`, `ExpenseTypeBody`: their write bodies.
- `ExpenseListQuery` (incl. `maintenanceTicketId`, `workType`, `paid`, `taxDeductible`), `ExpenseSummaryQuery`: the query params (type aliases, so they fit `apiFetch`'s `query`).
- `ExpenseCreateBody`, `ExpenseUpdateBody`: request bodies (`amount` is a number, optional with `hours` + `hourlyRate`; no / null `propertyId` = portfolio-wide; `workType`, `paidOn`).

## auditLog.ts
- `AuditLogEntry`: one GET /audit-log row (`action` e.g. "expense.updated", "payment.deleted", "refund.created", "charge.adjusted"; `entityType`, `entityId`, `details` (unknown, checked before use), `createdAt`, `user`). `AuditLogPage`, `AuditLogQuery` (`page`, `pageSize`, `entityType`, `entityId`, `from`, `to`).
- `AuditChange` (`{ from, to }`), `ExpenseUpdatedDetails` (`changes` per field), `ExpenseDeletedDetails` (the deleted `expense` and its `documents`), `AuditDocument`.

## maintenance.ts
- `MaintenancePriority` (`EMERGENCY | URGENT | NORMAL | LOW`), `MaintenanceStatus` (`OPEN | ASSIGNED | IN_PROGRESS | RESOLVED | CANCELLED`).
- `MaintenanceTicket`: one ticket (`ticketNumber` number, `property` / `unit` / `vendor` refs, `locationNote`, timestamps, money strings `estimatedCost` / `actualCost`, linked `expenses`, resolution and cancel fields, `sla { hours, dueAt, pastSla }`, `allowedActions`). `TicketExpense`: one linked expense. `TicketAllowedActions`.
- `TicketList`: GET /maintenance-tickets page with `statusCounts` (`TicketStatusCounts`: all 5 statuses, ignoring the status filter). `TicketSummary`: GET /maintenance-tickets/summary (`cost.averageMonthly` / `cost.averageMonths` as in the expense summary).
- `TicketListQuery`, `TicketSummaryQuery`: the query params. `TicketCreateBody`, `TicketUpdateBody`, `TicketResolveBody`: request bodies (money as numbers).
