import { useEffect, useMemo, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button, Caption, CurrencyInput, Input, Select, Textarea } from "@/components/atoms";
import { FormField, InlineError, toast } from "@/components/molecules";
import { Modal } from "@/components/organisms";
import { ApiError } from "@/lib/api";
import { formatFileSize } from "@/lib/files";
import { centsToAmount, toCents } from "@/lib/format";
import { applyServerErrorBy } from "@/lib/forms";
import { labelOptions, paymentMethodLabels, referenceHint, unitLabel } from "@/lib/labels";
import { formOptions } from "@/features/expenses/catalog";
import { useAuth } from "@/features/auth/authContext";
import { applyFileErrors, NO_FILES, totalBytes, type ExpenseFiles } from "@/features/expenses/expenseFiles";
import { ExpenseFilesField } from "@/features/expenses/ExpenseFilesField";
import {
  amountClearsHoursRate,
  createExpenseBody,
  expenseChanges,
  expenseDefaults,
  expenseErrorField,
  expenseSchema,
  PORTFOLIO,
  type ExpenseFormInput,
  type ExpenseFormOutput,
} from "@/features/expenses/form";
import { computedAmountCents, hoursRateLine } from "@/features/expenses/hoursRate";
import { propertyText } from "@/features/expenses/expenseText";
import { useCreateExpense, useExpenseCategories, useExpenseTypes, useUpdateExpense, useWorkTypes } from "@/features/expenses/hooks";
import { useProperties } from "@/features/properties/hooks";
import { useScope } from "@/features/scope/scopeContext";
import { useUnits } from "@/features/units/hooks";
import { useVendors } from "@/features/vendors/hooks";
import { findByLabel, LIST_WORDS } from "@/features/settings/expenseLists";
import { ListItemModal } from "@/features/settings/ListItemModal";
import type { Expense, ExpenseListKind } from "@/types/expense";

/** The "+ Add new category…" / "+ Add new type…" option at the bottom of the Category and Type selects (Owner only). */
const ADD_NEW = "__add_new__";

export interface ExpenseFormModalProps {
  /** Edit this expense (only when its allowedActions.edit); without it the modal records a new one. */
  expense?: Expense;
  onSaved?: (expense: Expense) => void;
  onClose: () => void;
}

/**
 * Add / edit expense. Type follows the category's defaultType until the user picks one; the unit list shows only the chosen
 * property's units and clears when the property changes; vendors are active ones (plus the expense's own, even archived).
 * "Portfolio-wide (no single property)" is Owner only. A manager saving a REJECTED expense resubmits it. An expense from a
 * maintenance ticket shows its property and unit read-only (they follow the ticket).
 * Hours + hourly rate work out the amount (live "1.75 h × $30.00 = $52.50"): on create the amount is then read-only and
 * left out of the body; on edit it stays editable, and typing only a new amount says it clears hours × rate. Picking a
 * vendor paid by the hour fills an empty rate. On create, invoices and payment slips go with the expense in one multipart
 * request; the server's file errors show under the file they name.
 * Backend 400 / 403 / 404 / 409 messages go under their field or at the top. Mount it only while open.
 */
export function ExpenseFormModal({ expense, onSaved, onClose }: ExpenseFormModalProps) {
  const { me } = useAuth();
  const isOwner = me?.role === "OWNER";
  const { propertyId: scope } = useScope();
  const categories = useExpenseCategories();
  const types = useExpenseTypes();
  const workTypes = useWorkTypes();
  const [files, setFiles] = useState<ExpenseFiles>(NO_FILES);
  const properties = useProperties();
  const units = useUnits();
  const vendors = useVendors();
  const create = useCreateExpense();
  const update = useUpdateExpense();
  const [formErrors, setFormErrors] = useState<string[]>([]);
  // "+ Add new…" (Owner): which list's modal is open, and the note under that field afterwards ("already exists, selected").
  const [adding, setAdding] = useState<ExpenseListKind | null>(null);
  const [listNote, setListNote] = useState<{ list: ExpenseListKind; text: string } | null>(null);
  // A new item to select once the refreshed list renders its option (a select can't show a value it has no option for).
  const pendingPick = useRef<{ list: ExpenseListKind; key: string } | null>(null);

  const defaultTypeOf = (key: string) => categories.data?.find((c) => c.key === key)?.defaultType;
  // Picked by hand: keep the type when the category changes. On edit it is decided on the first category change (once the
  // categories are loaded): a saved type that differs from its category's default was picked by hand.
  const [typeTouched, setTypeTouched] = useState<boolean | null>(expense ? null : false);
  const resubmits = !isOwner && expense?.status === "REJECTED";
  const ticket = expense?.maintenanceTicket ?? null;

  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    getValues,
    formState: { errors, isDirty, isSubmitting },
  } = useForm<ExpenseFormInput, unknown, ExpenseFormOutput>({
    resolver: zodResolver(expenseSchema),
    defaultValues: expenseDefaults(expense, scope),
    mode: "onTouched",
  });

  const propertyId = useWatch({ control, name: "propertyId" });
  const paymentMethod = useWatch({ control, name: "paymentMethod" });
  const [hours, hourlyRate, amount] = useWatch({ control, name: ["hours", "hourlyRate", "amount"] });
  const line = hoursRateLine(hours, hourlyRate);
  const computed = computedAmountCents(hours, hourlyRate);
  // Create: the amount follows hours × rate (read-only). Edit: it stays editable (typing only the amount clears hours × rate).
  const amountLocked = !expense && computed !== null;
  const clearsHoursRate = !!expense && amountClearsHoursRate({ amount, hours, hourlyRate }, expense);

  /** After hours or rate change: the amount becomes their product (when both are valid). */
  const recompute = () => {
    const cents = computedAmountCents(getValues("hours"), getValues("hourlyRate"));
    if (cents !== null) setValue("amount", centsToAmount(cents), { shouldDirty: true, shouldValidate: !!errors.amount });
  };
  /** A vendor paid by the hour fills an empty rate. */
  const onVendorChange = (vendorId: string) => {
    const v = vendors.data?.find((x) => x.id === vendorId);
    if (v?.rateUnit === "HOUR" && v.rateAmount && getValues("hourlyRate") === "") {
      setValue("hourlyRate", centsToAmount(toCents(v.rateAmount)), { shouldDirty: true });
      recompute();
    }
  };
  const unitOptions = useMemo(() => (units.data ?? []).filter((u) => u.propertyId === propertyId), [units.data, propertyId]);
  const vendorOptions = useMemo(
    () => (vendors.data ?? []).filter((v) => v.archivedAt === null || v.id === expense?.vendorId),
    [vendors.data, expense?.vendorId],
  );

  const confirmClose = () => (!isDirty && files === NO_FILES) || window.confirm("Discard changes?");
  const requestClose = () => {
    if (confirmClose()) onClose();
  };

  const onSubmit = handleSubmit(async (v) => {
    setFormErrors([]);
    try {
      if (expense) {
        const body = expenseChanges(v, expense);
        // Saving a rejected expense resubmits it, even with no changes.
        if (Object.keys(body).length > 0 || resubmits) {
          const saved = await update.mutateAsync({ id: expense.id, body });
          toast.success(resubmits ? `Expense ${saved.expenseNumber} resubmitted for approval` : `Expense ${saved.expenseNumber} updated`);
          onSaved?.(saved);
        }
      } else {
        const saved = await create.mutateAsync({ body: createExpenseBody(v), files });
        const docs = saved.documents.length > 0 ? ` with ${saved.documents.length} ${saved.documents.length === 1 ? "document" : "documents"}` : "";
        toast.success(saved.status === "APPROVED" ? `Expense ${saved.expenseNumber} recorded${docs}` : `Expense ${saved.expenseNumber} sent for approval${docs}`);
        onSaved?.(saved);
      }
      onClose();
    } catch (err) {
      // File messages ("invoiceFiles[2] (scan.exe): …") go under that file; the rest under their field or at the top.
      const fileResult = applyFileErrors(files, err instanceof ApiError ? err.messages : []);
      setFiles(fileResult.files);
      const fieldErr = err instanceof ApiError ? new ApiError(err.status, fileResult.rest, err.error, err.code, err.details) : err;
      setFormErrors(err instanceof ApiError && fileResult.rest.length === 0 ? [] : applyServerErrorBy(setError, fieldErr, expenseErrorField));
    }
  });

  const loadError = [categories, types, workTypes, properties, vendors].find((q) => q.isError);
  const submitLabel = isSubmitting ? "Saving..." : !expense ? (isOwner ? "Add expense" : "Send for approval") : resubmits ? "Save and resubmit" : "Save changes";

  /** A category picked: the type follows its default unless the user picked a type by hand. */
  const followCategory = (key: string) => {
    let touched = typeTouched;
    if (touched === null) {
      touched = expense ? expense.type !== (defaultTypeOf(expense.category) ?? expense.type) : false;
      setTypeTouched(touched);
    }
    const type = defaultTypeOf(key);
    if (type && !touched) setValue("type", type, { shouldDirty: true, shouldValidate: !!errors.type });
  };
  const categoryField = register("category", { onChange: (e: { target: { value: string } }) => followCategory(e.target.value) });
  const typeField = register("type", { onChange: () => setTypeTouched(true) });

  /** "+ Add new…" keeps the current choice in the select and opens the add modal; any other option goes to the form as usual. */
  const pickOrAdd =
    (list: ExpenseListKind, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => unknown) => (e: React.ChangeEvent<HTMLSelectElement>) => {
      setListNote(null);
      if (e.target.value === ADD_NEW) {
        e.target.value = getValues(list === "categories" ? "category" : "type");
        setAdding(list);
        return;
      }
      void onChange(e);
    };

  /** Put a category (its default type follows) or a type in the form. Its option must already be on screen. */
  const apply = (list: ExpenseListKind, key: string) => {
    if (list === "categories") {
      setValue("category", key, { shouldDirty: true, shouldValidate: true });
      followCategory(key);
    } else {
      setValue("type", key, { shouldDirty: true, shouldValidate: true });
      setTypeTouched(true);
    }
  };
  const hasKey = (list: ExpenseListKind, key: string) => (list === "categories" ? categories.data : types.data)?.some((i) => i.key === key) ?? false;

  /** Select a category or type by key: at once when it is listed, else after its list is refreshed and rendered (the effect below). */
  const select = (list: ExpenseListKind, key: string) => {
    if (hasKey(list, key)) return apply(list, key);
    pendingPick.current = { list, key };
    void (list === "categories" ? categories.refetch() : types.refetch());
  };

  /** 409 "already exists": select the existing one (an archived one can't be picked: say where to unarchive it). */
  const onExists = async (list: ExpenseListKind, label: string, archived: boolean) => {
    setAdding(null);
    const words = LIST_WORDS[list];
    if (archived) {
      setListNote({ list, text: `"${label}" already exists but is archived. Unarchive it in Settings › ${words.title} to use it.` });
      return;
    }
    const existing = list === "categories" ? findByLabel((await categories.refetch()).data, label) : findByLabel((await types.refetch()).data, label);
    if (!existing) return setListNote({ list, text: `"${label}" already exists.` });
    select(list, existing.key);
    setListNote({ list, text: `"${existing.label}" already exists, so it's selected.` });
  };

  // After a refreshed list renders: select the item waiting for its option.
  useEffect(() => {
    const pick = pendingPick.current;
    if (!pick || !hasKey(pick.list, pick.key)) return;
    pendingPick.current = null;
    apply(pick.list, pick.key);
    // apply and hasKey read the latest render; only a refreshed list should run this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories.data, types.data]);

  return (
    <Modal
      open
      onOpenChange={(open) => !open && onClose()}
      confirmClose={confirmClose}
      size="lg"
      title={expense ? `Edit expense ${expense.expenseNumber}` : "Add expense"}
      description={!expense && !isOwner ? "Your expenses go to the owner for approval." : undefined}
      footer={
        <>
          <Button onClick={requestClose} disabled={isSubmitting}>
            Cancel
          </Button>
          <Button type="submit" form="expense-form" variant="primary" disabled={isSubmitting} aria-busy={isSubmitting || undefined}>
            {submitLabel}
          </Button>
        </>
      }
    >
      <form id="expense-form" onSubmit={onSubmit} noValidate className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {expense?.status === "REJECTED" && expense.rejectionReason && (
          <InlineError
            className="md:col-span-2"
            title={`Rejected${expense.rejectedBy ? ` by ${expense.rejectedBy.name}` : ""}: ${expense.rejectionReason}`}
            description={resubmits ? "Fix it and save to send it for approval again." : undefined}
          />
        )}
        {formErrors.length > 0 && <InlineError title={formErrors.join(". ")} className="md:col-span-2" />}
        {loadError && <InlineError title="Couldn't load the form's lists" description="Close and reopen to try again." className="md:col-span-2" />}

        <FormField label="Description" htmlFor="ef-description" required error={errors.description?.message} className="md:col-span-2">
          <Input id="ef-description" autoFocus autoComplete="off" placeholder="e.g. Boiler repair, Unit 4B" {...register("description")} />
        </FormField>
        <FormField label="Date" htmlFor="ef-date" required error={errors.date?.message}>
          <Input id="ef-date" type="date" {...register("date")} />
        </FormField>
        <FormField
          label="Category"
          htmlFor="ef-category"
          required
          error={errors.category?.message}
          help={listNote?.list === "categories" ? listNote.text : undefined}
        >
          <Select id="ef-category" {...categoryField} onChange={pickOrAdd("categories", categoryField.onChange)}>
            <option value="">{categories.isPending ? "Loading categories..." : "Choose a category"}</option>
            {formOptions(categories.data, expense ? { key: expense.category, label: expense.categoryLabel } : null).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
            {isOwner && categories.data && <option value={ADD_NEW}>+ Add new category…</option>}
          </Select>
        </FormField>
        <FormField
          label="Type"
          htmlFor="ef-type"
          required
          error={errors.type?.message}
          help={listNote?.list === "types" ? listNote.text : "Set from the category; change it if needed."}
        >
          <Select id="ef-type" {...typeField} onChange={pickOrAdd("types", typeField.onChange)}>
            <option value="">{types.isPending ? "Loading types..." : "Choose a category first"}</option>
            {formOptions(types.data, expense ? { key: expense.type, label: expense.typeLabel } : null).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
            {isOwner && types.data && <option value={ADD_NEW}>+ Add new type…</option>}
          </Select>
        </FormField>
        <FormField label="Work type" htmlFor="ef-work" error={errors.workType?.message}>
          <Select id="ef-work" {...register("workType")}>
            <option value="">{workTypes.isPending ? "Loading work types..." : "Not set"}</option>
            {workTypes.data?.map((w) => (
              <option key={w.key} value={w.key}>
                {w.label}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Hours" htmlFor="ef-hours" error={errors.hours?.message} help="Optional, with the hourly rate.">
          <Input id="ef-hours" inputMode="decimal" autoComplete="off" placeholder="e.g. 1.75" {...register("hours", { onChange: recompute })} />
        </FormField>
        <FormField label="Hourly rate" htmlFor="ef-rate" error={errors.hourlyRate?.message}>
          <Controller
            control={control}
            name="hourlyRate"
            render={({ field }) => (
              <CurrencyInput
                id="ef-rate"
                name={field.name}
                value={field.value}
                onChange={(v) => {
                  field.onChange(v);
                  recompute();
                }}
                onBlur={field.onBlur}
              />
            )}
          />
        </FormField>
        {line && (
          <p className="m-0 text-small text-text-secondary md:col-span-2" aria-live="polite">
            <span className="tabular font-semibold text-text-primary">{line}</span>
          </p>
        )}

        <FormField
          label="Amount"
          htmlFor="ef-amount"
          required={!amountLocked}
          error={errors.amount?.message}
          help={amountLocked ? "Worked out from hours × rate." : clearsHoursRate ? "Changing the amount clears hours × rate." : undefined}
        >
          <Controller
            control={control}
            name="amount"
            render={({ field }) => (
              <CurrencyInput
                id="ef-amount"
                name={field.name}
                value={amountLocked && computed !== null ? centsToAmount(computed) : field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                readOnly={amountLocked}
                aria-readonly={amountLocked || undefined}
                className={amountLocked ? "bg-surface-2" : undefined}
              />
            )}
          />
        </FormField>
        <FormField label="Paid on" htmlFor="ef-paid" error={errors.paidOn?.message} help="Leave empty if it isn't paid yet.">
          <Input id="ef-paid" type="date" {...register("paidOn")} />
        </FormField>

        {ticket ? (
          <>
            {/* From a maintenance ticket: property and unit follow the ticket (409 otherwise), so they show read-only and keep their saved values. */}
            <FormField label="Property" htmlFor="ef-property" help={`Follows ticket #${ticket.ticketNumber}.`}>
              <Input id="ef-property" readOnly value={expense ? propertyText(expense) : ""} />
            </FormField>
            <FormField label="Unit" htmlFor="ef-unit" help={`Follows ticket #${ticket.ticketNumber}.`}>
              <Input id="ef-unit" readOnly value={expense?.unit ? `${unitLabel(expense.unit.unitNumber)}` : "Whole property"} />
            </FormField>
          </>
        ) : (
          <>
            <FormField label="Property" htmlFor="ef-property" required error={errors.propertyId?.message}>
              <Select id="ef-property" {...register("propertyId", { onChange: () => setValue("unitId", "", { shouldDirty: true }) })}>
                <option value="">{properties.isPending ? "Loading properties..." : "Choose a property"}</option>
                {isOwner && <option value={PORTFOLIO}>Portfolio-wide (no single property)</option>}
                {properties.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label="Unit" htmlFor="ef-unit" error={errors.unitId?.message} help={propertyId && propertyId !== PORTFOLIO ? "Optional." : "Choose a property first."}>
              <Select id="ef-unit" disabled={!propertyId || propertyId === PORTFOLIO} {...register("unitId")}>
                <option value="">{units.isPending ? "Loading units..." : "Whole property"}</option>
                {unitOptions.map((u) => (
                  <option key={u.id} value={u.id}>
                    {unitLabel(u.unitNumber)}
                  </option>
                ))}
              </Select>
            </FormField>
          </>
        )}

        <FormField label="Vendor" htmlFor="ef-vendor" error={errors.vendorId?.message} className="md:col-span-2">
          <Select id="ef-vendor" {...register("vendorId", { onChange: (e: { target: { value: string } }) => onVendorChange(e.target.value) })}>
            <option value="">{vendors.isPending ? "Loading vendors..." : "No vendor"}</option>
            {vendorOptions.map((v) => (
              <option key={v.id} value={v.id}>
                {v.archivedAt ? `${v.name} (archived)` : v.name}
              </option>
            ))}
          </Select>
        </FormField>
        {!expense && (
          <div className="md:col-span-2">
            <ExpenseFilesField field="invoiceFiles" label="Invoices" files={files} onChange={setFiles} disabled={isSubmitting} />
          </div>
        )}

        <FormField label="Payment method" htmlFor="ef-method" error={errors.paymentMethod?.message}>
          <Select id="ef-method" {...register("paymentMethod")}>
            <option value="">Not set</option>
            {labelOptions(paymentMethodLabels).map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Reference" htmlFor="ef-reference" error={errors.reference?.message} help={referenceHint(paymentMethod) ?? "Vendor invoice or other number."}>
          <Input id="ef-reference" autoComplete="off" {...register("reference")} />
        </FormField>
        {!expense && (
          <div className="md:col-span-2">
            <ExpenseFilesField field="paymentFiles" label="Payment slips / receipts" files={files} onChange={setFiles} disabled={isSubmitting} />
          </div>
        )}

        <FormField label="Notes" htmlFor="ef-notes" error={errors.notes?.message} className="md:col-span-2">
          <Textarea id="ef-notes" {...register("notes")} />
        </FormField>
        {!expense && totalBytes(files) > 0 && (
          <Caption className="md:col-span-2">Files together: {formatFileSize(totalBytes(files))} of 50 MB. They are saved with the expense, all or nothing.</Caption>
        )}
      </form>
      {adding && (
        <ListItemModal
          list={adding}
          item={null}
          types={types.data}
          onClose={() => setAdding(null)}
          onCreated={(item) => {
            const list = adding;
            setAdding(null);
            select(list, item.key);
          }}
          onExists={({ label, archived }) => void onExists(adding, label, archived)}
        />
      )}
    </Modal>
  );
}
