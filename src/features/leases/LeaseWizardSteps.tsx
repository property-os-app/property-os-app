import { Controller, type UseFormReturn } from "react-hook-form";
import { FilePlus2, Plus } from "lucide-react";
import { Body, Button, Caption, CurrencyInput, Dash, Input, Num, Select, Skeleton, Textarea, Toggle } from "@/components/atoms";
import { Card, FormField, KeyValueList, SegmentedControl } from "@/components/molecules";
import { centsToAmount, formatCurrency, formatDate, ordinal, parseDateOnly, todayISO, toCents } from "@/lib/format";
import { paymentFrequencyLabels, plural, signatureStatusLabels, labelOptions, unitStatusLabels, unitLabel } from "@/lib/labels";
import { compareNatural } from "@/lib/sort";
import { depositCapWarning } from "@/features/leases/depositCap";
import { MAX_ADDITIONAL_TERMS, formMissing, type FormInput, type FormOutput } from "@/features/leases/form";
import { WarningNote } from "@/features/leases/LeaseWarnings";
import { firstRentDate, termEndDate, termMonthsOf } from "@/features/leases/stats";
import { TagEditor } from "@/features/leases/TagEditor";
import type { TemplateOption } from "@/features/leases/templateOptions";
import { CoTenantPicker, TenantPicker, type PickedTenant } from "@/features/leases/TenantPicker";
import type { Property } from "@/types/property";
import type { Unit } from "@/types/unit";

type Form = UseFormReturn<FormInput, unknown, FormOutput>;

/** What every step needs from the wizard. */
export interface StepContext {
  form: Form;
  /** Unit can't change (lease is not a DRAFT). */
  unitLocked: boolean;
  /** ENDED / TERMINATED: only tags and notes can change. */
  closed: boolean;
  properties: Property[] | undefined;
  propertiesPending: boolean;
  /** Units of the chosen property (all visible units when none is chosen). */
  units: Unit[] | undefined;
  unitsPending: boolean;
  /** "Unit 4B, Maple Court" for a locked unit. */
  unitLine: string;
  lookupTenant: (id: string) => PickedTenant | undefined;
  /** Opens TenantFormModal over the wizard; the new tenant becomes the primary or a co-tenant. */
  onAddTenant: (role: "primary" | "co") => void;
  /** The user typed a due day (or edits a lease that has one): the start date no longer sets it. */
  dueDayManual: boolean;
  onDueDayEdited: () => void;
  /** Template select options (GET /lease-templates plus the lease's own and new ones). */
  templates: TemplateOption[];
  templatesPending: boolean;
  templatesError: boolean;
  /** Why the template can't change (signed lease), or null. */
  templateLocked: string | null;
  /** templates.manage: show "+ New template". */
  canCreateTemplate: boolean;
  /** Opens the template editor over the wizard; the new template gets selected. */
  onNewTemplate: () => void;
  /** After the template select changed (end-date prefill). */
  onTemplateChange: (templateId: string) => void;
  /** After the start date changed (end-date prefill). */
  onStartChange: (start: string) => void;
  /** The lease's additional terms are still loading (editing from the leases list). */
  termsLoading: boolean;
  /** Why the additional terms can't change (signed, closed, couldn't load), or null. */
  termsLock: string | null;
}

/** The due day as a number, or null when the field isn't a whole number from 1 to 31. */
function dueDayOf(value: string): number | null {
  const v = value.trim();
  return /^\d+$/.test(v) && Number(v) >= 1 && Number(v) <= 31 ? Number(v) : null;
}

const TERMS = ["3", "6", "9", "12", "24"] as const;
type Term = (typeof TERMS)[number] | "";

/** A value that can't be edited, shown as a disabled input. */
function ReadOnly({ id, value }: { id: string; value: string }) {
  return <Input id={id} value={value} readOnly disabled />;
}

const moneyText = (v: number | "") => (v === "" ? "" : formatCurrency(v));

/** Show the character count once the text is this long. */
const COUNT_FROM = 18_000;

/**
 * "Additional terms": the lease's own clauses, printed where the template has {{ lease.additionalTerms }}. Read-only with the
 * reason while locked (signed, closed); a skeleton while the lease's detail loads.
 */
function AdditionalTermsField({ form, termsLoading, termsLock }: StepContext) {
  const { register, watch, formState: { errors } } = form;
  const length = watch("additionalTerms").trim().length;
  const help = termsLock ?? (
    <>
      Printed where the template has {"{{ lease.additionalTerms }}"}; single line breaks are kept. Markdown works; no {"{{ }}"} fields or HTML.
      {length >= COUNT_FROM && ` ${length.toLocaleString("en-US")} / ${MAX_ADDITIONAL_TERMS.toLocaleString("en-US")} characters.`}
    </>
  );
  return (
    <FormField label="Additional terms" htmlFor="lw-terms" error={errors.additionalTerms?.message} help={help} className="md:col-span-2">
      {termsLoading ? (
        <Skeleton className="h-24 w-full" aria-label="Loading additional terms" />
      ) : (
        <Textarea
          id="lw-terms"
          rows={4}
          readOnly={termsLock !== null}
          placeholder={termsLock ? undefined : "e.g. The tenant takes care of the lawn. No smoking inside."}
          {...register("additionalTerms")}
        />
      )}
    </FormField>
  );
}

/* ---------- Step 1: Parties ---------- */

export function PartiesStep(ctx: StepContext) {
  const { form, unitLocked, closed, properties, units, lookupTenant, onAddTenant } = ctx;
  const { register, watch, setValue, getValues, formState: { errors } } = form;
  const propertyId = watch("propertyId");
  const primaryId = watch("primaryTenantId");
  const coIds = watch("coTenantIds");

  const unitField = register("unitId");
  const names = new Map(properties?.map((p) => [p.id, p.name]));
  const sortedUnits = [...(units ?? [])].sort(
    (a, b) => compareNatural(names.get(a.propertyId) ?? "", names.get(b.propertyId) ?? "") || compareNatural(a.unitNumber, b.unitNumber),
  );

  /** After the unit changes: fill an empty property, and prefill the rent with the listed rent unless the user typed another amount. */
  const onUnitChange = (beforeId: string, unitId: string) => {
    const before = units?.find((u) => u.id === beforeId);
    const next = units?.find((u) => u.id === unitId);
    if (!next) return;
    if (!getValues("propertyId")) setValue("propertyId", next.propertyId);
    const rent = getValues("rent");
    const prefilled = rent !== "" && before != null && before.monthlyRent !== null && toCents(rent) === toCents(before.monthlyRent);
    // A unit without a listed rent prefills nothing (and clears the other unit's); it is never $0.
    if (next.monthlyRent !== null && (rent === "" || prefilled)) setValue("rent", centsToAmount(toCents(next.monthlyRent)), { shouldDirty: true });
    else if (prefilled) setValue("rent", "", { shouldDirty: true });
  };

  const setPrimary = (t: PickedTenant | null) => {
    setValue("primaryTenantId", t?.id ?? "", { shouldDirty: true });
    // Never both: a co-tenant chosen as primary leaves the co-tenants.
    if (t && coIds.includes(t.id)) setValue("coTenantIds", coIds.filter((id) => id !== t.id), { shouldDirty: true });
  };

  const addTenantLink = (role: "primary" | "co") => (
    <Button size="sm" variant="ghost" icon={<Plus size={14} strokeWidth={1.5} />} onClick={() => onAddTenant(role)}>
      Add new tenant
    </Button>
  );

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {unitLocked ? (
        <FormField label="Unit" htmlFor="lw-unit" help="The unit can change only on a draft." className="md:col-span-2">
          <ReadOnly id="lw-unit" value={ctx.unitLine} />
        </FormField>
      ) : (
        <>
          <FormField label="Property" htmlFor="lw-property" help="Only filters the units.">
            <Select
              id="lw-property"
              {...register("propertyId", {
                onChange: (e: { target: { value: string } }) => {
                  // A unit of another property can't stay chosen.
                  const unit = units?.find((u) => u.id === getValues("unitId"));
                  if (unit && e.target.value && unit.propertyId !== e.target.value) setValue("unitId", "", { shouldDirty: true });
                },
              })}
            >
              <option value="">{ctx.propertiesPending ? "Loading properties..." : "All properties"}</option>
              {properties?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label="Unit" htmlFor="lw-unit" required error={errors.unitId?.message}>
            <Select
              id="lw-unit"
              {...unitField}
              onChange={(e) => {
                const before = getValues("unitId");
                void unitField.onChange(e);
                onUnitChange(before, e.target.value);
              }}
            >
              <option value="">{ctx.unitsPending ? "Loading units..." : sortedUnits.length === 0 ? "No units" : "Choose a unit"}</option>
              {sortedUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {propertyId ? "" : `${names.get(u.propertyId) ?? ""}: `}{unitLabel(u.unitNumber)} · {unitStatusLabels[u.status]}
                  {u.status === "OCCUPIED" ? " (has an active lease)" : ""}
                </option>
              ))}
            </Select>
          </FormField>
        </>
      )}

      <FormField
        label="Primary tenant"
        htmlFor="lw-primary"
        help={closed ? undefined : "Required to activate."}
        error={errors.primaryTenantId?.message}
        action={closed ? undefined : addTenantLink("primary")}
        className="md:col-span-2"
      >
        {closed ? (
          <ReadOnly id="lw-primary" value={primaryId ? (lookupTenant(primaryId)?.fullName ?? "") : "None"} />
        ) : (
          <TenantPicker id="lw-primary" value={primaryId} onChange={setPrimary} lookup={lookupTenant} />
        )}
      </FormField>

      <FormField
        label="Co-tenants"
        htmlFor="lw-co"
        error={errors.coTenantIds?.message}
        action={closed ? undefined : addTenantLink("co")}
        className="md:col-span-2"
      >
        {closed ? (
          <ReadOnly id="lw-co" value={coIds.map((id) => lookupTenant(id)?.fullName ?? "").join(", ") || "None"} />
        ) : (
          <CoTenantPicker
            id="lw-co"
            value={coIds}
            onChange={(ids) => setValue("coTenantIds", ids, { shouldDirty: true })}
            lookup={lookupTenant}
            primaryId={primaryId}
          />
        )}
      </FormField>
    </div>
  );
}

/* ---------- Step 2: Terms ---------- */

/** "Lease template": optional select, "+ New template" with templates.manage, disabled with a note on a signed lease. */
function TemplateField({ form, templates, templatesPending, templatesError, templateLocked, canCreateTemplate, onNewTemplate, onTemplateChange }: StepContext) {
  const { register, watch, formState: { errors } } = form;
  const chosen = templates.find((o) => o.value === watch("templateId"));
  // Unregistered while locked (ReadOnly): the value stays in the form state from the defaults.
  const help =
    templateLocked ??
    (templatesError
      ? "Couldn't load the templates. Close and reopen to try again."
      : chosen?.months
        ? `Its PDF is made from this template. Sets the end date to ${plural(chosen.months, "month")} from the start, unless you set it yourself.`
        : "The lease PDF is made from this template. Optional.");

  return (
    <FormField
      label="Lease template"
      htmlFor="lw-template"
      error={errors.templateId?.message}
      help={help}
      action={
        canCreateTemplate && !templateLocked ? (
          <Button size="sm" variant="ghost" icon={<FilePlus2 size={14} strokeWidth={1.5} />} onClick={onNewTemplate}>
            New template
          </Button>
        ) : undefined
      }
      className="md:col-span-2"
    >
      {templateLocked !== null ? (
        // Not a disabled Select: react-hook-form reads a disabled field as undefined.
        <ReadOnly id="lw-template" value={chosen?.label ?? "No template"} />
      ) : (
        <Select id="lw-template" {...register("templateId", { onChange: (e: { target: { value: string } }) => onTemplateChange(e.target.value) })}>
          <option value="">{templatesPending ? "Loading templates..." : "No template"}</option>
          {templates.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </Select>
      )}
    </FormField>
  );
}

export function TermsStep(ctx: StepContext) {
  const { form, closed, units, dueDayManual, onDueDayEdited, onStartChange } = ctx;
  const { register, control, watch, setValue, getValues, formState: { errors } } = form;
  const start = watch("startDate");
  const end = watch("endDate");
  const unit = units?.find((u) => u.id === watch("unitId"));
  const months = termMonthsOf(start, end);
  const term: Term = months !== null && (TERMS as readonly string[]).includes(String(months)) ? (String(months) as Term) : "";
  const dueDay = dueDayOf(watch("rentDueDay"));
  const firstRent = firstRentDate(start, dueDay);

  /** Rent is billed on the move-in day: the due day follows the start date until the user sets it by hand. */
  const followStart = (from: string) => {
    const day = parseDateOnly(from)?.d;
    if (dueDayManual || day === undefined) return;
    setValue("rentDueDay", String(day), { shouldDirty: true, shouldValidate: Boolean(errors.rentDueDay) });
  };

  const pickTerm = (value: Term) => {
    if (!value) return;
    const from = getValues("startDate") || todayISO();
    setValue("startDate", from, { shouldDirty: true });
    setValue("endDate", termEndDate(from, Number(value)) ?? "", { shouldDirty: true, shouldValidate: true });
    followStart(from);
  };

  const dueHelp =
    dueDay === null
      ? "Defaults to the day of the start date."
      : `Rent is billed on the ${ordinal(dueDay)} of each month${start ? `, starting ${formatDate(start)}` : ""}.${dueDay >= 29 ? " In shorter months, the last day of the month." : ""}`;

  if (closed) {
    const v = form.getValues();
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <FormField label="Lease template" htmlFor="lw-template" className="md:col-span-2">
          <ReadOnly id="lw-template" value={ctx.templates.find((o) => o.value === v.templateId)?.label ?? "No template"} />
        </FormField>
        <FormField label="Start date" htmlFor="lw-start"><ReadOnly id="lw-start" value={formatDate(v.startDate)} /></FormField>
        <FormField label="End date" htmlFor="lw-end"><ReadOnly id="lw-end" value={formatDate(v.endDate)} /></FormField>
        <FormField label="Monthly rent" htmlFor="lw-rent"><ReadOnly id="lw-rent" value={moneyText(v.rent)} /></FormField>
        <FormField label="Rent due day" htmlFor="lw-due"><ReadOnly id="lw-due" value={v.rentDueDay} /></FormField>
        <FormField label="Late fee" htmlFor="lw-fee"><ReadOnly id="lw-fee" value={moneyText(v.lateFeeAmount)} /></FormField>
        <FormField label="Grace period (days)" htmlFor="lw-grace"><ReadOnly id="lw-grace" value={v.lateFeeGraceDays} /></FormField>
        <FormField label="Auto-renew" htmlFor="lw-renew"><ReadOnly id="lw-renew" value={v.autoRenew ? "On" : "Off"} /></FormField>
        {v.additionalTerms.trim() && (
          <FormField label="Additional terms" htmlFor="lw-terms" className="md:col-span-2">
            <Textarea id="lw-terms" rows={4} value={v.additionalTerms} readOnly disabled />
          </FormField>
        )}
        <Caption className="md:col-span-2">This lease is closed: only tags and notes can change here.</Caption>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <TemplateField {...ctx} />
      <AdditionalTermsField {...ctx} />

      <FormField label="Start date" htmlFor="lw-start" required error={errors.startDate?.message}>
        <Input
          id="lw-start"
          type="date"
          {...register("startDate", {
            deps: ["endDate"],
            onChange: (e: { target: { value: string } }) => {
              followStart(e.target.value);
              onStartChange(e.target.value);
            },
          })}
        />
      </FormField>
      <FormField label="End date" htmlFor="lw-end" required error={errors.endDate?.message}>
        <Input id="lw-end" type="date" {...register("endDate")} />
      </FormField>

      <div className="flex flex-col gap-1.5 md:col-span-2">
        <span className="text-small text-text-secondary">Lease term</span>
        <SegmentedControl<Term>
          aria-label="Lease term in months"
          value={term}
          onChange={pickTerm}
          segments={TERMS.map((m) => ({ value: m, label: `${m} months` }))}
          className="w-fit max-w-full flex-wrap"
        />
        <Caption>{start ? "Sets the end date from the start date." : "Sets the start date to today and the end date from it."}</Caption>
      </div>

      <FormField
        label="Monthly rent"
        htmlFor="lw-rent"
        required
        error={errors.rent?.message}
        help={unit && unit.monthlyRent !== null ? `Listed rent for ${unitLabel(unit.unitNumber)} is ${formatCurrency(unit.monthlyRent)}` : undefined}
      >
        <Controller
          control={control}
          name="rent"
          render={({ field }) => <CurrencyInput id="lw-rent" name={field.name} value={field.value} onChange={field.onChange} onBlur={field.onBlur} />}
        />
      </FormField>
      <FormField label="Payment frequency" htmlFor="lw-frequency" help="Monthly for now.">
        <ReadOnly id="lw-frequency" value={paymentFrequencyLabels[watch("paymentFrequency")]} />
      </FormField>

      <FormField label="Rent due day" htmlFor="lw-due" required error={errors.rentDueDay?.message} help={dueHelp}>
        <Input id="lw-due" inputMode="numeric" {...register("rentDueDay", { onChange: onDueDayEdited })} />
      </FormField>
      {firstRent && firstRent !== start ? (
        <Caption className="md:pt-7">
          The first rent date is {formatDate(firstRent)}. The days from {formatDate(start)} to then aren't billed automatically; you can bill them from the Rent Roll.
        </Caption>
      ) : (
        <div className="hidden md:block" />
      )}

      <FormField label="Late fee" htmlFor="lw-fee" error={errors.lateFeeAmount?.message}>
        <Controller
          control={control}
          name="lateFeeAmount"
          render={({ field }) => <CurrencyInput id="lw-fee" name={field.name} value={field.value} onChange={field.onChange} onBlur={field.onBlur} />}
        />
      </FormField>
      <FormField label="Grace period (days)" htmlFor="lw-grace" error={errors.lateFeeGraceDays?.message}>
        <Input id="lw-grace" inputMode="numeric" {...register("lateFeeGraceDays")} />
      </FormField>

      <Card padding="compact" className="flex items-center justify-between gap-4 md:col-span-2">
        <div>
          <div className="font-semibold text-text-primary">Auto-renew</div>
          <Caption>Flag this lease for renewal when the term ends.</Caption>
        </div>
        <Controller
          control={control}
          name="autoRenew"
          render={({ field }) => <Toggle aria-label="Auto-renew" checked={field.value} onChange={field.onChange} />}
        />
      </Card>
    </div>
  );
}

/* ---------- Step 3: Deposit ---------- */

export function DepositStep({ form, closed, properties }: StepContext) {
  const { register, control, getValues, setValue, watch, formState: { errors } } = form;
  const v = getValues();
  // Warn early about the New York deposit cap; the server's warnings after saving are the source of truth.
  const [propertyId, rent, frequency, deposit, petDeposit] = watch(["propertyId", "rent", "paymentFrequency", "deposit", "petDeposit"]);
  const capWarning = closed ? null : depositCapWarning({ state: properties?.find((p) => p.id === propertyId)?.state, rent, frequency, deposit, petDeposit });

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {closed ? (
        <FormField label="Security deposit" htmlFor="lw-deposit"><ReadOnly id="lw-deposit" value={moneyText(v.deposit)} /></FormField>
      ) : (
        <FormField
          label="Security deposit"
          htmlFor="lw-deposit"
          required
          error={errors.deposit?.message}
          action={
            <Button size="sm" variant="ghost" onClick={() => setValue("deposit", getValues("rent"), { shouldDirty: true, shouldValidate: true })}>
              Same as rent
            </Button>
          }
        >
          <Controller
            control={control}
            name="deposit"
            render={({ field }) => <CurrencyInput id="lw-deposit" name={field.name} value={field.value} onChange={field.onChange} onBlur={field.onBlur} />}
          />
        </FormField>
      )}

      {closed ? (
        <FormField label="Pet deposit" htmlFor="lw-pet-deposit"><ReadOnly id="lw-pet-deposit" value={v.petDeposit === "" ? "None" : moneyText(v.petDeposit)} /></FormField>
      ) : (
        <FormField label="Pet deposit" htmlFor="lw-pet-deposit" help={errors.petDeposit ? undefined : "Optional. Held and settled with the security deposit."} error={errors.petDeposit?.message}>
          <Controller
            control={control}
            name="petDeposit"
            render={({ field }) => <CurrencyInput id="lw-pet-deposit" name={field.name} value={field.value} onChange={field.onChange} onBlur={field.onBlur} />}
          />
        </FormField>
      )}

      {closed ? (
        <FormField label="E-signature status" htmlFor="lw-esign"><ReadOnly id="lw-esign" value={signatureStatusLabels[v.signatureStatus]} /></FormField>
      ) : (
        <FormField label="E-signature status" htmlFor="lw-esign" error={errors.signatureStatus?.message}>
          <Select id="lw-esign" {...register("signatureStatus")}>
            {labelOptions(signatureStatusLabels).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </FormField>
      )}

      {capWarning && <WarningNote title="Deposits above the New York cap" text={`${capWarning} You can still save.`} className="md:col-span-2" />}

      <FormField label="Tags" htmlFor="lw-tags-tag-input" error={errors.tags?.message} className="md:col-span-2">
        <Controller
          control={control}
          name="tags"
          render={({ field }) => <TagEditor idPrefix="lw-tags" value={field.value} onChange={field.onChange} />}
        />
      </FormField>

      <FormField label="Notes" htmlFor="lw-notes" error={errors.notes?.message} className="md:col-span-2">
        <Textarea id="lw-notes" {...register("notes")} />
      </FormField>
    </div>
  );
}

/* ---------- Step 4: Review ---------- */

export function ReviewStep({ form, closed, units, unitLine, lookupTenant, templates, isCreate, leaseStatus }: StepContext & { isCreate: boolean; leaseStatus?: string }) {
  const v = form.watch();
  const unit = units?.find((u) => u.id === v.unitId);
  const months = termMonthsOf(v.startDate, v.endDate);
  const missing = closed ? [] : formMissing(v);
  const coNames = v.coTenantIds.map((id) => lookupTenant(id)?.fullName ?? "").filter(Boolean);
  const dueDay = dueDayOf(v.rentDueDay);
  const firstRent = firstRentDate(v.startDate, dueDay);
  const lateFee = v.lateFeeAmount === "" ? 0 : v.lateFeeAmount;

  const missingNote = isCreate
    ? "Fill these in to create and activate the lease, or save it as a draft."
    : leaseStatus === "ACTIVE"
      ? "An active lease needs all of these before you can save."
      : "You can save the draft now and activate it later.";

  return (
    <div className="flex flex-col gap-4">
      {missing.length > 0 && (
        <Card padding="compact" className="flex flex-col gap-1 border-warning/40 bg-warning-soft">
          <div className="font-semibold text-warning">Missing to activate</div>
          <ul className="m-0 list-disc pl-5 text-body text-text-primary">
            {missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
          <Caption>{missingNote}</Caption>
        </Card>
      )}
      <KeyValueList
        labelWidth={150}
        items={[
          { label: "Unit", value: unit ? `${unitLabel(unit.unitNumber)}` : unitLine || <Dash /> },
          { label: "Primary tenant", value: v.primaryTenantId ? (lookupTenant(v.primaryTenantId)?.fullName ?? <Dash />) : <Dash /> },
          { label: "Co-tenants", value: coNames.length > 0 ? coNames.join(", ") : <Dash /> },
          {
            label: "Term",
            value:
              v.startDate || v.endDate ? (
                <span>
                  {formatDate(v.startDate)} to {formatDate(v.endDate)}
                  {months !== null && <Caption className="ml-2">{plural(months, "month")}</Caption>}
                </span>
              ) : (
                <Dash />
              ),
          },
          {
            label: "Rent",
            value:
              v.rent === "" ? (
                <Dash />
              ) : (
                <Num>
                  {formatCurrency(v.rent)}
                  {dueDay !== null ? `, billed on the ${ordinal(dueDay)} of each month` : ""}
                  {firstRent ? `, first rent ${formatDate(firstRent)}` : ""}
                </Num>
              ),
          },
          { label: "Payment frequency", value: paymentFrequencyLabels[v.paymentFrequency] },
          {
            label: "Late fee",
            value: <Num>{lateFee === 0 ? "None" : `${formatCurrency(lateFee)} after a ${v.lateFeeGraceDays || 0}-day grace period`}</Num>,
          },
          { label: "Security deposit", value: v.deposit === "" ? <Dash /> : <Num>{formatCurrency(v.deposit)}</Num> },
          { label: "Pet deposit", value: v.petDeposit === "" ? "None" : <Num>{formatCurrency(v.petDeposit)}</Num> },
          { label: "Auto-renew", value: v.autoRenew ? "On" : "Off" },
          { label: "Tags", value: v.tags.length > 0 ? v.tags.join(", ") : <Dash /> },
          { label: "E-signature", value: signatureStatusLabels[v.signatureStatus] },
          { label: "Template", value: v.templateId ? (templates.find((o) => o.value === v.templateId)?.label ?? <Dash />) : "No template" },
          { label: "Additional terms", value: v.additionalTerms.trim() ? <Body as="span" className="line-clamp-4 whitespace-pre-line">{v.additionalTerms.trim()}</Body> : "None" },
          { label: "Notes", value: v.notes.trim() ? <Body as="span" className="whitespace-pre-line">{v.notes.trim()}</Body> : <Dash /> },
        ]}
      />
    </div>
  );
}
