/**
 * Add / Edit Lease wizard: form schema, defaults, request bodies and server-error routing.
 * Rules from ../property-os-api/docs/frontend-handoff/rules.md (Leases) and ../property-os-api/docs/frontend-handoff/API.md (POST / PATCH /leases).
 */
import type { FieldErrors } from "react-hook-form";
import { z } from "zod";
import { ApiError } from "@/lib/api";
import { centsToAmount, toCents } from "@/lib/format";
import { paymentFrequencyLabels, signatureStatusLabels } from "@/lib/labels";
import { MAX_TAGS, coTenants, isClosed, missingToActivate, parseLeaseFieldsMessage, primaryTenant } from "@/features/leases/stats";
import type { Lease, LeaseCreateBody, LeaseUpdateBody, PaymentFrequency, SignatureStatus } from "@/types/lease";
import type { Unit } from "@/types/unit";

export const STEPS = ["Parties", "Terms", "Deposit", "Review"] as const;

const FREQUENCIES = Object.keys(paymentFrequencyLabels) as [PaymentFrequency, ...PaymentFrequency[]];
const SIGNATURES = Object.keys(signatureStatusLabels) as [SignatureStatus, ...SignatureStatus[]];

/** rent, deposit, petDeposit, lateFeeAmount: 0 to 9,999,999,999.99 (API.md, POST /leases). */
const MAX_MONEY_CENTS = 999_999_999_999;
/** lateFeeGraceDays: integer 0 to 2,147,483,647. */
const MAX_GRACE_DAYS = 2_147_483_647;
/** additionalTerms: at most 20,000 characters after trimming. */
export const MAX_ADDITIONAL_TERMS = 20_000;
/** A merge tag ("{{ key }}"), which the backend refuses in additionalTerms. "{{}}" is plain text. */
const MERGE_TAG = /\{\{[^{}]*\S[^{}]*\}\}/;

const money = (label: string) =>
  z.union([z.number(), z.literal("")]).refine((v) => v === "" || toCents(v) <= MAX_MONEY_CENTS, `${label} can be at most $9,999,999,999.99.`);

// Input type="date" gives "" or "YYYY-MM-DD".
const date = z.string().refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use a full date.");

/** Format rules only. Activation rules (required fields) are checked by missingToActivate. */
export const schema = z
  .object({
    /** Only filters the unit list; never sent. */
    propertyId: z.string(),
    unitId: z.string().min(1, "Choose a unit."),
    primaryTenantId: z.string(),
    coTenantIds: z.array(z.string()),
    startDate: date,
    endDate: date,
    rent: money("Monthly rent"),
    paymentFrequency: z.enum(FREQUENCIES),
    /** A lease template id, or "" for none. */
    templateId: z.string(),
    rentDueDay: z
      .string()
      .trim()
      .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 31), "Use a day from 1 to 31.")
      .transform((v) => (v === "" ? null : Number(v))),
    lateFeeAmount: money("Late fee"),
    lateFeeGraceDays: z
      .string()
      .trim()
      .refine((v) => /^\d+$/.test(v), "Use a whole number, 0 or more.")
      .refine((v) => !/^\d+$/.test(v) || Number(v) <= MAX_GRACE_DAYS, "Grace period can be at most 2,147,483,647 days.")
      .transform(Number),
    autoRenew: z.boolean(),
    deposit: money("Security deposit"),
    /** Optional on every status (not needed to activate). */
    petDeposit: money("Pet deposit"),
    tags: z.array(z.string()).max(MAX_TAGS, `A lease can have at most ${MAX_TAGS} tags.`),
    signatureStatus: z.enum(SIGNATURES),
    notes: z.string().trim(),
    /** Markdown; "" = none. */
    additionalTerms: z
      .string()
      .trim()
      .max(MAX_ADDITIONAL_TERMS, "Additional terms can be at most 20,000 characters.")
      .refine((v) => !MERGE_TAG.test(v), "Additional terms can't contain {{ }} fields. Type the values instead."),
  })
  .superRefine((v, ctx) => {
    // The backend checks this on every status (create, edit, activate); the form catches it first.
    if (v.startDate && v.endDate && v.endDate <= v.startDate) {
      ctx.addIssue({ code: "custom", path: ["endDate"], message: "End date must be after the start date." });
    }
  });

export type FormInput = z.input<typeof schema>;
export type FormOutput = z.output<typeof schema>;
export type FieldName = keyof FormInput;

/** The fields each step shows (Continue validates only these). */
export const STEP_FIELDS: FieldName[][] = [
  ["propertyId", "unitId", "primaryTenantId", "coTenantIds"],
  ["templateId", "additionalTerms", "startDate", "endDate", "rent", "paymentFrequency", "rentDueDay", "lateFeeAmount", "lateFeeGraceDays", "autoRenew"],
  ["deposit", "petDeposit", "tags", "signatureStatus", "notes"],
  [],
];

/** Backend field names (same as the form's) for applyServerError. */
export const SERVER_FIELDS = [
  "unitId",
  "primaryTenantId",
  "coTenantIds",
  "templateId",
  "additionalTerms",
  "startDate",
  "endDate",
  "rent",
  "paymentFrequency",
  "rentDueDay",
  "lateFeeAmount",
  "lateFeeGraceDays",
  "autoRenew",
  "deposit",
  "petDeposit",
  "tags",
  "signatureStatus",
  "notes",
] as const satisfies readonly FieldName[];

export function stepOf(field: string): number {
  const i = STEP_FIELDS.findIndex((fields) => fields.includes(field as FieldName));
  return i === -1 ? 0 : i;
}

/** First step that has a validation error (handleSubmit's onInvalid). */
export function firstErrorStep(errors: FieldErrors<FormInput>): number {
  const steps = Object.keys(errors).map(stepOf);
  return steps.length > 0 ? Math.min(...steps) : 0;
}

/** API money string -> CurrencyInput value. */
function moneyValue(value: string | null | undefined): number | "" {
  return value === null || value === undefined || value === "" ? "" : centsToAmount(toCents(value));
}

export interface WizardPresets {
  /** Edit this lease. */
  lease?: Lease;
  /** Create: preset unit (unit drawer). Also prefills the rent. */
  unit?: Unit;
  /** Create: preset property (the sidebar scope). */
  propertyId?: string | null;
  /** Create: preset primary tenant (tenant drawer). */
  tenantId?: string;
}

export function defaults({ lease, unit, propertyId, tenantId }: WizardPresets): FormInput {
  if (lease) {
    return {
      propertyId: lease.unit.property.id,
      unitId: lease.unitId,
      primaryTenantId: primaryTenant(lease)?.id ?? "",
      coTenantIds: coTenants(lease).map((t) => t.id),
      templateId: lease.template?.id ?? "",
      startDate: lease.startDate ?? "",
      endDate: lease.endDate ?? "",
      rent: moneyValue(lease.rent),
      paymentFrequency: lease.paymentFrequency,
      rentDueDay: lease.rentDueDay !== null ? String(lease.rentDueDay) : "",
      lateFeeAmount: moneyValue(lease.lateFeeAmount),
      lateFeeGraceDays: String(lease.lateFeeGraceDays),
      autoRenew: lease.autoRenew,
      deposit: moneyValue(lease.deposit),
      petDeposit: moneyValue(lease.petDeposit),
      tags: lease.tags,
      signatureStatus: lease.signatureStatus,
      notes: lease.notes ?? "",
      additionalTerms: lease.additionalTerms ?? "",
    };
  }
  return {
    propertyId: unit?.propertyId ?? propertyId ?? "",
    unitId: unit?.id ?? "",
    primaryTenantId: tenantId ?? "",
    coTenantIds: [],
    // The default template is preselected by the wizard once GET /lease-templates loads (the server never applies it).
    templateId: "",
    startDate: "",
    endDate: "",
    rent: moneyValue(unit?.monthlyRent),
    // Only MONTHLY for now (only MONTHLY leases are billed automatically).
    paymentFrequency: "MONTHLY",
    // Filled from the start date's day (Terms step) until the user types a due day.
    rentDueDay: "",
    lateFeeAmount: 0,
    lateFeeGraceDays: "5",
    autoRenew: false,
    deposit: "",
    petDeposit: "",
    tags: [],
    signatureStatus: "NOT_SENT",
    notes: "",
    additionalTerms: "",
  };
}

/** What the form still misses to activate (friendly names). Works on raw form values. */
export function formMissing(v: FormInput): string[] {
  return missingToActivate({
    primaryTenantId: v.primaryTenantId,
    startDate: v.startDate,
    endDate: v.endDate,
    rent: v.rent,
    deposit: v.deposit,
    rentDueDay: v.rentDueDay.trim(),
  });
}

/** POST /leases body. Empty optional fields are left out (never null on create). `activate` sends status "ACTIVE". */
export function createBody(v: FormOutput, activate: boolean): LeaseCreateBody {
  return {
    unitId: v.unitId,
    ...(activate ? { status: "ACTIVE" as const } : {}),
    signatureStatus: v.signatureStatus,
    paymentFrequency: v.paymentFrequency,
    lateFeeAmount: v.lateFeeAmount === "" ? 0 : v.lateFeeAmount,
    lateFeeGraceDays: v.lateFeeGraceDays,
    autoRenew: v.autoRenew,
    tags: v.tags,
    ...(v.primaryTenantId ? { primaryTenantId: v.primaryTenantId } : {}),
    ...(v.coTenantIds.length > 0 ? { coTenantIds: v.coTenantIds } : {}),
    ...(v.startDate ? { startDate: v.startDate } : {}),
    ...(v.endDate ? { endDate: v.endDate } : {}),
    ...(v.rent !== "" ? { rent: v.rent } : {}),
    ...(v.deposit !== "" ? { deposit: v.deposit } : {}),
    ...(v.petDeposit !== "" ? { petDeposit: v.petDeposit } : {}),
    ...(v.rentDueDay !== null ? { rentDueDay: v.rentDueDay } : {}),
    ...(v.notes ? { notes: v.notes } : {}),
    ...(v.templateId ? { templateId: v.templateId } : {}),
    ...(v.additionalTerms ? { additionalTerms: v.additionalTerms } : {}),
  };
}

/**
 * Why the lease's additional terms can't change now, or null when they can (rules.md, Leases: DRAFT and ACTIVE, also while
 * PENDING; never while the STORED signature status is SIGNED; never ENDED / TERMINATED). A new lease: null.
 */
export function additionalTermsLock(lease: Lease | undefined): string | null {
  if (!lease) return null;
  if (isClosed(lease)) return "This lease is closed, so its additional terms can't change.";
  if (lease.signatureStatus === "SIGNED") return "Signed leases keep their additional terms. To change them, set E-signature to Not sent or Pending, save, then edit again.";
  return null;
}

const sameIds = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

/**
 * PATCH /leases/:id body with only the changed fields. Never status. templateId only when it changed (the same id would keep
 * the pinned version anyway); cleared = null. Never on ENDED / TERMINATED.
 * ENDED / TERMINATED: only tags and notes (the deposits are locked). ACTIVE: never unitId, never null for dates, rent, deposit, rentDueDay
 * or the primary tenant. DRAFT: everything, cleared fields become null. Tenants only when they changed.
 * additionalTerms: only when it changed, cleared = null; never while locked (additionalTermsLock) or when `lease` has no
 * additionalTerms (a GET /leases row: the old value is unknown).
 */
export function updateBody(v: FormOutput, lease: Lease): LeaseUpdateBody {
  const body: LeaseUpdateBody = {};
  if (v.tags.join("\n") !== lease.tags.join("\n")) body.tags = v.tags;
  if (v.notes !== (lease.notes ?? "")) body.notes = v.notes || null;
  if (isClosed(lease)) return body;

  const draft = lease.status === "DRAFT";
  // A cleared value is sent as null only on a DRAFT; on an ACTIVE lease it is left out (Save is blocked anyway).
  const clearable = <T>(next: T | null, before: T | null, set: (value: T | null) => void) => {
    if (next === before) return;
    if (next !== null) set(next);
    else if (draft) set(null);
  };

  if (draft && v.unitId !== lease.unitId) body.unitId = v.unitId;
  if (v.templateId !== (lease.template?.id ?? "")) body.templateId = v.templateId || null;
  if (lease.additionalTerms !== undefined && !additionalTermsLock(lease) && v.additionalTerms !== (lease.additionalTerms ?? "").trim()) {
    body.additionalTerms = v.additionalTerms || null;
  }

  clearable(v.primaryTenantId || null, primaryTenant(lease)?.id ?? null, (x) => (body.primaryTenantId = x));
  if (!sameIds(v.coTenantIds, coTenants(lease).map((t) => t.id))) body.coTenantIds = v.coTenantIds;

  clearable(v.startDate || null, lease.startDate, (x) => (body.startDate = x));
  clearable(v.endDate || null, lease.endDate, (x) => (body.endDate = x));
  const rent = v.rent === "" ? null : toCents(v.rent);
  clearable(rent, lease.rent === null ? null : toCents(lease.rent), () => (body.rent = v.rent === "" ? null : v.rent));
  const deposit = v.deposit === "" ? null : toCents(v.deposit);
  clearable(deposit, lease.deposit === null ? null : toCents(lease.deposit), () => (body.deposit = v.deposit === "" ? null : v.deposit));
  clearable(v.rentDueDay, lease.rentDueDay, (x) => (body.rentDueDay = x));
  // Optional even on an ACTIVE lease: clearing it sends null on DRAFT and ACTIVE.
  const pet = v.petDeposit === "" ? null : toCents(v.petDeposit);
  if (pet !== (lease.petDeposit === null ? null : toCents(lease.petDeposit))) body.petDeposit = v.petDeposit === "" ? null : v.petDeposit;

  const lateFee = v.lateFeeAmount === "" ? 0 : v.lateFeeAmount;
  if (toCents(lateFee) !== toCents(lease.lateFeeAmount)) body.lateFeeAmount = lateFee;
  if (v.lateFeeGraceDays !== lease.lateFeeGraceDays) body.lateFeeGraceDays = v.lateFeeGraceDays;
  if (v.autoRenew !== lease.autoRenew) body.autoRenew = v.autoRenew;
  if (v.paymentFrequency !== lease.paymentFrequency) body.paymentFrequency = v.paymentFrequency;
  if (v.signatureStatus !== lease.signatureStatus) body.signatureStatus = v.signatureStatus;
  return body;
}

/**
 * The step to show after a server error: a field message jumps to its field's step, an overlap (409) or a template message to Terms,
 * a missing-fields message to Review, "ACTIVE, so it needs" / ENDED "Not allowed" to the step of the first named field,
 * tenant / unit messages to Parties. Otherwise stay on `current`.
 */
export function serverErrorStep(err: unknown, current: number): number {
  if (!(err instanceof ApiError)) return current;
  for (const m of err.messages) {
    const field = SERVER_FIELDS.find((f) => m === f || m.startsWith(`${f} `));
    if (field) return stepOf(field);
    if (m.includes("overlapping")) return 1;
    // "Lease template … not found / is archived", "Lease … is signed; its template can't be changed": the picker is on Terms.
    if (m.startsWith("Lease template") || m.includes("its template") || m.includes("its additional terms")) return 1;
    const fields = parseLeaseFieldsMessage(m);
    if (fields?.kind === "missing") return 3;
    if (fields && fields.fields.length > 0) return stepOf(fields.fields[0]);
    if (/^(Tenant|Unit)/.test(m) || m.includes("access to this property")) return 0;
  }
  return current;
}
