/**
 * The add / edit property form without its UI: rules, starting values and request bodies (unit-tested).
 * Rules: ../property-os-api/docs/frontend-handoff/rules.md (Properties), plus the US formats for state and ZIP.
 */
import { z } from "zod";
import { centsToAmount, parseDateOnly, toCents, todayUTC } from "@/lib/format";
import { propertyTypeLabels } from "@/lib/labels";
import { yearBuiltError, yearBuiltValue } from "@/features/properties/yearBuilt";
import type { Property, PropertyCreateBody, PropertyType, PropertyUpdateBody } from "@/types/property";

const PROPERTY_TYPES = Object.keys(propertyTypeLabels) as [PropertyType, ...PropertyType[]];
/** Money fields: 0 to 9,999,999,999.99. */
const MAX_VALUE_CENTS = 999_999_999_999;
const STATE_RE = /^[A-Z]{2}$/;
const ZIP_RE = /^\d{5}(-\d{4})?$/;
/** "Number of units" on create: the Add unit chain opens this many times. */
const MAX_UNIT_COUNT = 200;
const MAX_TEXT = 100;
const MAX_URL = 500;

/** Form fields a backend message can belong to (applyServerError). */
export const PROPERTY_FIELDS = [
  "name", "street", "city", "state", "zip", "propertyType", "description", "managerIds",
  "squareFeet", "lotSizeSqft", "county", "buildingType", "bedrooms", "bathrooms", "yearBuilt", "taxParcelId", "zillowUrl",
  "purchasePrice", "purchaseDate", "currentValue", "currentValueAsOf", "annualPropertyTax",
] as const;

const required = (what: string) => z.string().trim().min(1, `Enter the ${what}.`);

/** An optional whole number typed as text ("3,150" is fine); "" = not set (null). */
const wholeNumber = (min: number, max: number) =>
  z
    .string()
    .transform((v) => v.replace(/[,\s]/g, ""))
    .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) >= min && Number(v) <= max), `Use a whole number from ${min} to ${max.toLocaleString("en-US")}.`)
    .transform((v) => (v === "" ? null : Number(v)));

const money = () => z.union([z.number(), z.literal("")]).refine((v) => v === "" || toCents(v) <= MAX_VALUE_CENTS, "Use at most $9,999,999,999.99.");

const shortText = () => z.string().trim().max(MAX_TEXT, `Use at most ${MAX_TEXT} characters.`);

/** In edit mode state and ZIP are checked only when changed, so older values in another format can still be saved. */
export function makePropertySchema(original?: Property, today = todayUTC()) {
  const unchanged = (value: string, before: string | undefined) => before !== undefined && value === before;
  const pastDate = () =>
    z
      .string()
      .refine((v) => v === "" || parseDateOnly(v) !== null, "Enter a real date.")
      .refine((v) => v === "" || v <= today, "The date can't be in the future.");
  return z.object({
    name: required("name"),
    street: required("street"),
    city: required("city"),
    state: required("state")
      .transform((v) => v.toUpperCase())
      .refine((v) => unchanged(v, original?.state.toUpperCase()) || STATE_RE.test(v), "Use the 2-letter state code, e.g. CA."),
    zip: required("ZIP").refine((v) => unchanged(v, original?.zip) || ZIP_RE.test(v), "Use 5 digits or 5+4, e.g. 94110 or 94110-1234."),
    propertyType: z.string().min(1, "Choose a property type.").pipe(z.enum(PROPERTY_TYPES)),
    description: z.string().trim(),

    squareFeet: wholeNumber(1, 1_000_000),
    lotSizeSqft: wholeNumber(1, 100_000_000),
    county: shortText(),
    buildingType: z.string(),
    bedrooms: wholeNumber(0, 100),
    bathrooms: z
      .string()
      .trim()
      .refine((v) => v === "" || (/^\d+(\.[05]0*)?$/.test(v) && Number(v) <= 100), "Use a number from 0 to 100 in steps of 0.5, e.g. 2.5.")
      .transform((v) => (v === "" ? null : Number(v))),
    /** "" = not set; a whole year from 1600 to this UTC year + 5. */
    yearBuilt: z
      .string()
      .superRefine((v, ctx) => {
        const message = yearBuiltError(v, today);
        if (message) ctx.addIssue({ code: "custom", message });
      })
      .transform(yearBuiltValue),
    taxParcelId: shortText(),
    zillowUrl: z
      .string()
      .trim()
      .max(MAX_URL, `Use at most ${MAX_URL} characters.`)
      .refine((v) => v === "" || (v.startsWith("https://") && URL.canParse(v)), "Use a full link that starts with https://."),

    purchasePrice: money(),
    purchaseDate: pastDate(),
    currentValue: money(),
    currentValueAsOf: pastDate(),
    annualPropertyTax: money(),

    managerIds: z.array(z.string()),
    // Create only, never sent to the API.
    unitCount: z
      .string()
      .trim()
      .refine((v) => v === "" || (/^\d+$/.test(v) && Number(v) <= MAX_UNIT_COUNT), `Use a whole number from 0 to ${MAX_UNIT_COUNT}.`)
      .transform((v) => (v === "" ? 0 : Number(v))),
  });
}

export type PropertyFormInput = z.input<ReturnType<typeof makePropertySchema>>;
export type PropertyFormOutput = z.output<ReturnType<typeof makePropertySchema>>;

const text = (v: string | number | null | undefined) => (v === null || v === undefined ? "" : String(v));
const amount = (v: string | null | undefined): number | "" => (v === null || v === undefined ? "" : centsToAmount(toCents(v)));

export function propertyFormDefaults(p?: Property): PropertyFormInput {
  return {
    name: p?.name ?? "",
    street: p?.street ?? "",
    city: p?.city ?? "",
    state: p?.state ?? "",
    zip: p?.zip ?? "",
    propertyType: p?.propertyType ?? "",
    description: p?.description ?? "",
    squareFeet: text(p?.squareFeet),
    lotSizeSqft: text(p?.lotSizeSqft),
    county: p?.county ?? "",
    buildingType: p?.buildingType ?? "",
    bedrooms: text(p?.bedrooms),
    // "2.0" reads as "2".
    bathrooms: p?.bathrooms ? String(Number(p.bathrooms)) : "",
    yearBuilt: text(p?.yearBuilt),
    taxParcelId: p?.taxParcelId ?? "",
    zillowUrl: p?.zillowUrl ?? "",
    purchasePrice: amount(p?.purchasePrice),
    // "YYYY-MM-DD" in and out, kept as it is (never new Date()).
    purchaseDate: p?.purchaseDate ?? "",
    currentValue: amount(p?.currentValue),
    currentValueAsOf: p?.currentValueAsOf ?? "",
    annualPropertyTax: amount(p?.annualPropertyTax),
    managerIds: [],
    unitCount: "",
  };
}

/** POST body: empty optional fields are left out. The Add form only has the price, the closing date and the basics. */
export function propertyCreateBody(v: PropertyFormOutput, { money: sendMoney }: { money: boolean }): PropertyCreateBody {
  return {
    name: v.name,
    street: v.street,
    city: v.city,
    state: v.state,
    zip: v.zip,
    propertyType: v.propertyType,
    ...(sendMoney && v.purchasePrice !== "" ? { purchasePrice: v.purchasePrice } : {}),
    ...(v.purchaseDate ? { purchaseDate: v.purchaseDate } : {}),
    ...(v.description ? { description: v.description } : {}),
    ...(v.managerIds.length > 0 ? { managerIds: v.managerIds } : {}),
  };
}

const sameMoney = (v: number | "", before: string | null) => (v === "" ? before === null : before !== null && toCents(v) === toCents(before));

/**
 * PATCH body with only the changed fields; a cleared field is null. `money: false` (a manager): the Owner-only keys are
 * never in the body, because the backend answers 403 even for null.
 */
export function propertyUpdateBody(v: PropertyFormOutput, p: Property, { money: sendMoney }: { money: boolean }): PropertyUpdateBody {
  const body: PropertyUpdateBody = {};
  if (v.name !== p.name) body.name = v.name;
  if (v.street !== p.street) body.street = v.street;
  if (v.city !== p.city) body.city = v.city;
  if (v.state !== p.state.toUpperCase()) body.state = v.state;
  if (v.zip !== p.zip) body.zip = v.zip;
  if (v.propertyType !== p.propertyType) body.propertyType = v.propertyType;

  for (const key of ["squareFeet", "lotSizeSqft", "bedrooms", "yearBuilt"] as const) if (v[key] !== p[key]) body[key] = v[key];
  for (const key of ["description", "county", "buildingType", "taxParcelId", "zillowUrl", "purchaseDate"] as const) {
    if (v[key] !== (p[key] ?? "")) body[key] = v[key] === "" ? null : v[key];
  }
  if (v.bathrooms !== (p.bathrooms === null ? null : Number(p.bathrooms))) body.bathrooms = v.bathrooms;

  if (!sendMoney) return body;
  for (const key of ["purchasePrice", "currentValue", "annualPropertyTax"] as const) {
    const value = v[key];
    if (!sameMoney(value, p[key])) body[key] = value === "" ? null : value;
  }
  // Only when the user picked another date. Left alone or cleared: the server keeps it, or sets today when the value changes.
  // Without a current value the API refuses it.
  if (v.currentValue !== "" && v.currentValueAsOf !== "" && v.currentValueAsOf !== p.currentValueAsOf) body.currentValueAsOf = v.currentValueAsOf;
  return body;
}
