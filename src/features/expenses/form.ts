/** The Add / Edit expense form: schema, defaults, request bodies and error routing (rules.md "Expenses"). */
import { z } from "zod";
import { centsToAmount, todayISO, toCents } from "@/lib/format";
import { paymentMethodLabels } from "@/lib/labels";
import { computedAmountCents, formatHours, hoursToHundredths, MAX_HOURS_HUNDREDTHS } from "@/features/expenses/hoursRate";
import type { Expense, ExpenseCreateBody, ExpenseUpdateBody } from "@/types/expense";
import type { SelectablePaymentMethod } from "@/types/ledger";

/** The Property select's value for "Portfolio-wide (no single property)" (no propertyId, Owner only). */
export const PORTFOLIO = "portfolio";

const METHODS = Object.keys(paymentMethodLabels) as [SelectablePaymentMethod, ...SelectablePaymentMethod[]];
/** amount: 0.01 to 9,999,999,999.99. */
const MAX_AMOUNT_CENTS = 999_999_999_999;

const baseSchema = z.object({
  // Input type="date" gives "" or "YYYY-MM-DD".
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Choose the date."),
  description: z.string().trim().min(1, "Enter a description.").max(200, "Keep it under 200 characters."),
  /** Optional when hours and hourlyRate are both filled (the server works it out). Checked in superRefine. */
  amount: z.union([z.number(), z.literal("")]),
  category: z.string().min(1, "Choose a category."),
  /** A key from GET /expenses/types (active, or the expense's own archived one). */
  type: z.string().min(1, "Choose a type."),
  /** A property id, or PORTFOLIO. */
  propertyId: z.string().min(1, "Choose a property."),
  // The unit select is disabled without a property, and a disabled input reads as undefined.
  unitId: z
    .string()
    .optional()
    .transform((v) => v ?? ""),
  vendorId: z.string(),
  paymentMethod: z.union([z.enum(METHODS), z.literal("")]),
  reference: z.string().trim().max(100, "Keep the reference under 100 characters."),
  notes: z.string().trim().max(2000, "Keep the notes under 2,000 characters."),
  /** A key from GET /expenses/work-types, or "" (none). */
  workType: z.string(),
  /** "1.75": 0.01 – 9,999.99, max 2 decimals; "" = none. */
  hours: z.string().trim(),
  hourlyRate: z.union([z.number(), z.literal("")]),
  /** "" = not paid yet. */
  paidOn: z.string().refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "Choose the date, or leave it empty."),
});

export const expenseSchema = baseSchema.superRefine((v, ctx) => {
  const hoursFilled = v.hours !== "";
  const rateFilled = v.hourlyRate !== "";
  const hours = hoursToHundredths(v.hours);
  if (hoursFilled && (hours === null || hours < 1 || hours > MAX_HOURS_HUNDREDTHS))
    ctx.addIssue({ code: "custom", path: ["hours"], message: "Enter hours from 0.01 to 9,999.99 (max 2 decimals)." });
  if (rateFilled && toCents(v.hourlyRate) <= 0) ctx.addIssue({ code: "custom", path: ["hourlyRate"], message: "Enter a rate greater than $0." });
  if (rateFilled && toCents(v.hourlyRate) > MAX_AMOUNT_CENTS) ctx.addIssue({ code: "custom", path: ["hourlyRate"], message: "The rate can be at most $9,999,999,999.99." });
  if (hoursFilled && !rateFilled) ctx.addIssue({ code: "custom", path: ["hourlyRate"], message: "Enter the hourly rate too, or clear the hours." });
  if (rateFilled && !hoursFilled) ctx.addIssue({ code: "custom", path: ["hours"], message: "Enter the hours too, or clear the rate." });

  const computed = computedAmountCents(v.hours, v.hourlyRate);
  if (computed !== null) {
    if (computed < 1) ctx.addIssue({ code: "custom", path: ["hours"], message: "Hours × rate must come to at least $0.01." });
    if (computed > MAX_AMOUNT_CENTS) ctx.addIssue({ code: "custom", path: ["hours"], message: "Hours × rate can be at most $9,999,999,999.99." });
  }
  // The amount is required unless both hours and rate are filled; when typed it must be a valid amount.
  if (v.amount === "" ? computed === null : toCents(v.amount) <= 0) ctx.addIssue({ code: "custom", path: ["amount"], message: "Enter an amount greater than $0." });
  if (v.amount !== "" && toCents(v.amount) > MAX_AMOUNT_CENTS) ctx.addIssue({ code: "custom", path: ["amount"], message: "The amount can be at most $9,999,999,999.99." });
});

export type ExpenseFormInput = z.input<typeof expenseSchema>;
export type ExpenseFormOutput = z.output<typeof expenseSchema>;
export type ExpenseField = keyof ExpenseFormInput;

export const EXPENSE_FIELDS = [
  "date",
  "description",
  "amount",
  "category",
  "type",
  "propertyId",
  "unitId",
  "vendorId",
  "paymentMethod",
  "reference",
  "notes",
  "workType",
  "hours",
  "hourlyRate",
  "paidOn",
] as const satisfies readonly ExpenseField[];

/** Form values from an expense; a new one starts today, on the sidebar's property (if one is picked). The type is set from the category. */
export function expenseDefaults(e?: Expense, scope?: string | null): ExpenseFormInput {
  const cents = toCents(e?.amount);
  return {
    date: e?.date ?? todayISO(),
    description: e?.description ?? "",
    amount: cents > 0 ? centsToAmount(cents) : "",
    category: e?.category ?? "",
    type: e?.type ?? "",
    propertyId: e ? (e.propertyId ?? PORTFOLIO) : (scope ?? ""),
    unitId: e?.unitId ?? "",
    vendorId: e?.vendorId ?? "",
    paymentMethod: e?.paymentMethod ?? "",
    reference: e?.reference ?? "",
    notes: e?.notes ?? "",
    workType: e?.workType ?? "",
    hours: e?.hours ?? "",
    hourlyRate: e?.hourlyRate ? centsToAmount(toCents(e.hourlyRate)) : "",
    paidOn: e?.paidOn ?? "",
  };
}

const amountOf = (v: number | "") => centsToAmount(toCents(v || 0));
const propertyOf = (v: string) => (v === PORTFOLIO ? null : v);

const hoursOf = (v: string) => Number(formatHours(hoursToHundredths(v) ?? 0));
const rateOf = (v: number | "") => centsToAmount(toCents(v || 0));

/** True when both hours and rate are filled: the server works out the amount. */
export function usesHoursRate(v: Pick<ExpenseFormOutput, "hours" | "hourlyRate">): boolean {
  return v.hours !== "" && v.hourlyRate !== "";
}

/**
 * POST body: no propertyId for portfolio-wide; empty optional fields left out; the amount as a number. With hours and
 * rate, both are sent and the amount is left out (the server sets round(hours × rate, 2)).
 */
export function createExpenseBody(v: ExpenseFormOutput): ExpenseCreateBody {
  const body: ExpenseCreateBody = { date: v.date, description: v.description, category: v.category, type: v.type };
  if (usesHoursRate(v)) {
    body.hours = hoursOf(v.hours);
    body.hourlyRate = rateOf(v.hourlyRate);
  } else body.amount = amountOf(v.amount);
  const propertyId = propertyOf(v.propertyId);
  if (propertyId) {
    body.propertyId = propertyId;
    if (v.unitId) body.unitId = v.unitId;
  }
  if (v.vendorId) body.vendorId = v.vendorId;
  if (v.paymentMethod) body.paymentMethod = v.paymentMethod;
  if (v.reference) body.reference = v.reference;
  if (v.notes) body.notes = v.notes;
  if (v.workType) body.workType = v.workType;
  if (v.paidOn) body.paidOn = v.paidOn;
  return body;
}

/**
 * True when an edit changes only the amount of an expense that has hours and rate (and the amount differs from their
 * product): the server then keeps the typed amount and clears hours and rate. The form says so next to the amount.
 */
export function amountClearsHoursRate(v: Pick<ExpenseFormInput, "amount" | "hours" | "hourlyRate">, e: Expense | undefined): boolean {
  if (!e?.hours || !e.hourlyRate) return false;
  const sameHours = hoursToHundredths(v.hours) === hoursToHundredths(e.hours);
  const sameRate = v.hourlyRate !== "" && toCents(v.hourlyRate) === toCents(e.hourlyRate);
  if (!sameHours || !sameRate || v.amount === "") return false;
  return toCents(v.amount) !== computedAmountCents(e.hours, e.hourlyRate);
}

/**
 * PATCH body with only the changed fields (null when cleared). A category change always sends the type too (the server
 * would reset it to the new category's default otherwise); a property change always sends the unit (null or the new one).
 * An expense from a maintenance ticket never sends its property or unit (they follow the ticket: 409 otherwise).
 */
export function expenseChanges(v: ExpenseFormOutput, e: Expense): ExpenseUpdateBody {
  const body: ExpenseUpdateBody = {};
  if (v.date !== e.date) body.date = v.date;
  if (v.description !== e.description) body.description = v.description;
  const hoursChanged = hoursToHundredths(v.hours) !== hoursToHundredths(e.hours);
  const rateChanged = (v.hourlyRate === "" ? null : toCents(v.hourlyRate)) !== (e.hourlyRate ? toCents(e.hourlyRate) : null);
  if (hoursChanged || rateChanged) {
    // Changing either sends both (the server checks the pair and recomputes the amount); clearing both keeps the amount.
    const both = usesHoursRate(v);
    body.hours = both ? hoursOf(v.hours) : null;
    body.hourlyRate = both ? rateOf(v.hourlyRate) : null;
    if (!both && toCents(v.amount || 0) !== toCents(e.amount)) body.amount = amountOf(v.amount);
  } else if (toCents(v.amount || 0) !== toCents(e.amount)) {
    // Only the amount: on an expense with hours and rate the server clears them (unless it equals their product).
    body.amount = amountOf(v.amount);
  }
  if (v.category !== e.category) {
    body.category = v.category;
    body.type = v.type;
  } else if (v.type !== e.type) body.type = v.type;
  const propertyId = propertyOf(v.propertyId);
  if (e.maintenanceTicketId) {
    // Locked: property and unit follow the ticket.
  } else if (propertyId !== e.propertyId) {
    body.propertyId = propertyId;
    body.unitId = propertyId && v.unitId ? v.unitId : null;
  } else if ((v.unitId || null) !== e.unitId) body.unitId = v.unitId || null;
  if ((v.vendorId || null) !== e.vendorId) body.vendorId = v.vendorId || null;
  if ((v.paymentMethod || null) !== e.paymentMethod) body.paymentMethod = v.paymentMethod || null;
  if ((v.reference || null) !== e.reference) body.reference = v.reference || null;
  if ((v.notes || null) !== e.notes) body.notes = v.notes || null;
  if ((v.workType || null) !== e.workType) body.workType = v.workType || null;
  if ((v.paidOn || null) !== e.paidOn) body.paidOn = v.paidOn || null;
  return body;
}

/** A backend message's field: validation messages by their leading field name, plus the property, unit and vendor messages. */
export function expenseErrorField(message: string): ExpenseField | null {
  if (message.startsWith("Only the Owner can record expenses for all properties") || message.startsWith("Property ")) return "propertyId";
  if (message.startsWith("Unit ")) return "unitId";
  if (message.startsWith("Vendor ")) return "vendorId";
  return EXPENSE_FIELDS.find((f) => message === f || message.startsWith(`${f} `)) ?? null;
}
