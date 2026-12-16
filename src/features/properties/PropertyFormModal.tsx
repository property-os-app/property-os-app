import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Caption, Checkbox, CurrencyInput, H3, Input, Select, Skeleton, Textarea } from "@/components/atoms";
import { FormField, InlineError, toast } from "@/components/molecules";
import { Modal } from "@/components/organisms";
import { applyServerError } from "@/lib/forms";
import { todayUTC } from "@/lib/format";
import { labelOptions, plural, propertyTypeLabels, readableValue } from "@/lib/labels";
import { useAuth } from "@/features/auth/authContext";
import { can } from "@/features/auth/permissions";
import { useBuildingTypes, useCreateProperty, useManagers, useUpdateProperty } from "@/features/properties/hooks";
import {
  makePropertySchema,
  PROPERTY_FIELDS,
  propertyCreateBody,
  propertyFormDefaults,
  propertyUpdateBody,
  type PropertyFormInput,
  type PropertyFormOutput,
} from "@/features/properties/propertyForm";
import { maxYearBuilt, MIN_YEAR_BUILT } from "@/features/properties/yearBuilt";
import type { Property } from "@/types/property";

/** A part of the edit form that can be opened directly. */
export type PropertyFormSection = "details" | "value";

export interface PropertyFormModalProps {
  /** Edit this property; without it the modal creates one. */
  property?: Property;
  /** Edit only: scroll to this section and focus its first field. */
  section?: PropertyFormSection;
  onClose: () => void;
  /** Create only: called with the new property and the "Number of units" (0 when empty), before onClose. */
  onCreated?: (property: Property, unitCount: number) => void;
}

/** A titled group of fields in the two-column form. `focusOnOpen`: scrolled to, with its first field focused, when the form opens. */
function FormSection({ title, focusOnOpen, children }: { title: string; focusOnOpen?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLFieldSetElement>(null);
  useEffect(() => {
    if (!focusOnOpen) return;
    // After the modal has put the focus on its first field.
    const frame = requestAnimationFrame(() => {
      ref.current?.scrollIntoView({ block: "start" });
      ref.current?.querySelector<HTMLElement>("input, select")?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusOnOpen]);
  return (
    <fieldset ref={ref} className="m-0 min-w-0 border-0 p-0 md:col-span-2">
      <legend className="mb-3 w-full border-t border-border-subtle p-0 pt-4">
        <H3 as="span">{title}</H3>
      </legend>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">{children}</div>
    </fieldset>
  );
}

/** Add / edit property modal (OWNER, or a manager with properties.create / properties.edit). Mount it only while open, so each opening starts with a fresh form.
 * Add: the basics, purchase price and closing date. Edit: Basics, Details and Value (Owner only; a manager gets the closing date under Details). */
export function PropertyFormModal({ property, section, onClose, onCreated }: PropertyFormModalProps) {
  const isEdit = Boolean(property);
  const { me } = useAuth();
  // Only the owner may send managerIds (a manager gets 403); a manager is assigned to the new property automatically.
  const showManagers = !isEdit && me !== null && can(me, "manager.assign");
  // "Number of units" opens Add unit afterwards: only for users who may create units.
  const showUnitCount = !isEdit && me !== null && can(me, "unit.create");
  // The Owner-only money fields: hidden and never sent for a manager.
  const showMoney = me !== null && can(me, "property.value");
  const managers = useManagers();
  const buildingTypes = useBuildingTypes();
  const create = useCreateProperty();
  const update = useUpdateProperty();
  const [formErrors, setFormErrors] = useState<string[]>([]);

  const schema = useMemo(() => makePropertySchema(property), [property]);
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<PropertyFormInput, unknown, PropertyFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: propertyFormDefaults(property),
    mode: "onTouched",
  });

  const hasCurrentValue = useWatch({ control, name: "currentValue" }) !== "";
  const today = todayUTC();

  const confirmClose = () => !isDirty || window.confirm("Discard changes?");
  const requestClose = () => {
    if (confirmClose()) onClose();
  };

  const onSubmit = handleSubmit(async (v) => {
    setFormErrors([]);
    try {
      if (property) {
        const body = propertyUpdateBody(v, property, { money: showMoney });
        if (Object.keys(body).length > 0) {
          const saved = await update.mutateAsync({ id: property.id, body });
          toast.success(`Property ${saved.name} updated`);
        }
      } else {
        const body = propertyCreateBody(v, { money: showMoney });
        const saved = await create.mutateAsync(body);
        toast.success(`Property ${saved.name} created`);
        onCreated?.(saved, v.unitCount);
      }
      onClose();
    } catch (err) {
      setFormErrors(applyServerError(setError, err, PROPERTY_FIELDS));
    }
  });

  const moneyField = (name: "purchasePrice" | "currentValue" | "annualPropertyTax", label: string, id: string, help?: string) => (
    <FormField label={label} htmlFor={id} error={errors[name]?.message} help={help}>
      <Controller
        control={control}
        name={name}
        render={({ field }) => <CurrencyInput id={id} name={field.name} value={field.value} onChange={field.onChange} onBlur={field.onBlur} invalid={Boolean(errors[name])} />}
      />
    </FormField>
  );
  const closingDate = (
    <FormField label="Closing date" htmlFor="pf-date" error={errors.purchaseDate?.message}>
      <Input id="pf-date" type="date" max={today} {...register("purchaseDate")} />
    </FormField>
  );
  const savedType = property?.buildingType ?? null;

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      confirmClose={confirmClose}
      size="lg"
      title={isEdit ? "Edit property" : "Add property"}
      footer={
        <>
          <Button onClick={requestClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="property-form" variant="primary" disabled={isSubmitting} aria-busy={isSubmitting || undefined}>
            {isSubmitting ? "Saving..." : isEdit ? "Save changes" : "Add property"}
          </Button>
        </>
      }
    >
      <form id="property-form" onSubmit={onSubmit} noValidate className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {formErrors.length > 0 && <InlineError title={formErrors.join(". ")} className="md:col-span-2" />}

        <FormField label="Name" htmlFor="pf-name" required error={errors.name?.message} className="md:col-span-2">
          <Input id="pf-name" autoFocus={!section} {...register("name")} />
        </FormField>
        <FormField label="Street" htmlFor="pf-street" required error={errors.street?.message} className="md:col-span-2">
          <Input id="pf-street" autoComplete="street-address" {...register("street")} />
        </FormField>
        <FormField label="City" htmlFor="pf-city" required error={errors.city?.message}>
          <Input id="pf-city" {...register("city")} />
        </FormField>
        <FormField label="State" htmlFor="pf-state" required error={errors.state?.message} help={isEdit ? undefined : "2 letters, e.g. CA"}>
          <Input id="pf-state" className="uppercase" maxLength={isEdit ? undefined : 2} {...register("state")} />
        </FormField>
        <FormField label="ZIP" htmlFor="pf-zip" required error={errors.zip?.message}>
          <Input id="pf-zip" inputMode="numeric" {...register("zip")} />
        </FormField>
        <FormField label="Property type" htmlFor="pf-type" required error={errors.propertyType?.message}>
          <Select id="pf-type" {...register("propertyType")}>
            <option value="">Choose a type</option>
            {labelOptions(propertyTypeLabels).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </FormField>
        {!isEdit && showMoney && moneyField("purchasePrice", "Purchase price", "pf-price")}
        {!isEdit && closingDate}
        {showUnitCount && (
          <FormField
            label="Number of units"
            htmlFor="pf-units"
            error={errors.unitCount?.message}
            help="Optional. After saving, Add unit opens this many times."
          >
            <Input id="pf-units" inputMode="numeric" {...register("unitCount")} />
          </FormField>
        )}
        <FormField label="Description" htmlFor="pf-description" error={errors.description?.message} className="md:col-span-2">
          <Textarea id="pf-description" {...register("description")} />
        </FormField>

        {isEdit && (
          <FormSection title="Details" focusOnOpen={section === "details"}>
            <FormField label="Square feet" htmlFor="pf-sqft" error={errors.squareFeet?.message}>
              <Input id="pf-sqft" inputMode="numeric" autoComplete="off" placeholder="e.g. 3150" {...register("squareFeet")} />
            </FormField>
            <FormField label="Lot size" htmlFor="pf-lot" error={errors.lotSizeSqft?.message} help="In square feet">
              <Input id="pf-lot" inputMode="numeric" autoComplete="off" placeholder="e.g. 8712" {...register("lotSizeSqft")} />
            </FormField>
            <FormField label="Bedrooms" htmlFor="pf-beds" error={errors.bedrooms?.message}>
              <Input id="pf-beds" inputMode="numeric" autoComplete="off" {...register("bedrooms")} />
            </FormField>
            <FormField label="Bathrooms" htmlFor="pf-baths" error={errors.bathrooms?.message} help="Half baths count as 0.5, e.g. 2.5">
              <Input id="pf-baths" inputMode="decimal" autoComplete="off" {...register("bathrooms")} />
            </FormField>
            <FormField
              label="Building type"
              htmlFor="pf-building"
              error={errors.buildingType?.message ?? (buildingTypes.isError ? "Couldn't load the building types." : undefined)}
              action={
                buildingTypes.isError ? (
                  <Button size="sm" variant="ghost" onClick={() => void buildingTypes.refetch()}>
                    Retry
                  </Button>
                ) : undefined
              }
            >
              {/* A new key once the list loads, so the saved type is selected in it. */}
              <Select key={buildingTypes.data ? "loaded" : "loading"} id="pf-building" disabled={buildingTypes.isPending} {...register("buildingType")}>
                <option value="">{buildingTypes.isPending ? "Loading..." : "Not set"}</option>
                {buildingTypes.data?.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
                {savedType && !buildingTypes.data?.some((t) => t.key === savedType) && <option value={savedType}>{readableValue(savedType)}</option>}
              </Select>
            </FormField>
            <FormField label="Year built" htmlFor="pf-year" error={errors.yearBuilt?.message} help={`${MIN_YEAR_BUILT} to ${maxYearBuilt(today)}`}>
              <Input id="pf-year" inputMode="numeric" maxLength={4} placeholder="e.g. 1998" autoComplete="off" {...register("yearBuilt")} />
            </FormField>
            <FormField label="County" htmlFor="pf-county" error={errors.county?.message}>
              <Input id="pf-county" autoComplete="off" {...register("county")} />
            </FormField>
            <FormField label="Tax parcel ID" htmlFor="pf-parcel" error={errors.taxParcelId?.message}>
              <Input id="pf-parcel" autoComplete="off" {...register("taxParcelId")} />
            </FormField>
            {!showMoney && closingDate}
            <FormField label="Zillow link" htmlFor="pf-zillow" error={errors.zillowUrl?.message} help="Starts with https://" className="md:col-span-2">
              <Input id="pf-zillow" type="url" inputMode="url" autoComplete="off" placeholder="https://www.zillow.com/homedetails/..." {...register("zillowUrl")} />
            </FormField>
          </FormSection>
        )}

        {isEdit && showMoney && (
          <FormSection title="Value" focusOnOpen={section === "value"}>
            {moneyField("purchasePrice", "Purchase price", "pf-price")}
            {closingDate}
            {moneyField("currentValue", "Current value", "pf-current")}
            <FormField
              label="Value as of"
              htmlFor="pf-asof"
              error={hasCurrentValue ? errors.currentValueAsOf?.message : undefined}
              help={hasCurrentValue ? "Leave as is to use today when you change the value." : "Enter a current value first."}
            >
              <Input id="pf-asof" type="date" max={today} {...register("currentValueAsOf")} disabled={!hasCurrentValue} />
            </FormField>
            {moneyField("annualPropertyTax", "Annual property tax", "pf-tax")}
          </FormSection>
        )}

        {showManagers && (
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0 md:col-span-2">
            <legend className="mb-1.5 text-small text-text-secondary">Assign managers</legend>
            {managers.isPending ? (
              <Skeleton className="h-16" />
            ) : managers.isError ? (
              <InlineError title="Couldn't load managers" onRetry={() => void managers.refetch()} />
            ) : managers.data.length === 0 ? (
              <Caption>No managers yet. Manager accounts are created by the developer for now.</Caption>
            ) : (
              <div className="flex flex-col gap-2 rounded-control border border-border-subtle p-3">
                {managers.data.map((m) => (
                  <Checkbox
                    key={m.id}
                    value={m.id}
                    {...register("managerIds")}
                    label={
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-semibold">{m.name}</span>
                        <Caption>{m.email}</Caption>
                        <Caption>· {plural(m.assignedPropertyCount, "property", "properties")}</Caption>
                      </span>
                    }
                  />
                ))}
              </div>
            )}
            {errors.managerIds?.message && <Caption className="text-danger">{errors.managerIds.message}</Caption>}
          </fieldset>
        )}
      </form>
    </Modal>
  );
}
