import { describe, expect, it } from "vitest";
import { amountClearsHoursRate, createExpenseBody, expenseChanges, expenseDefaults, expenseErrorField, expenseSchema, PORTFOLIO } from "@/features/expenses/form";
import type { Expense } from "@/types/expense";

const saved: Expense = {
  id: "e1",
  expenseNumber: "EXP-2026-0001",
  date: "2026-10-01",
  description: "Boiler repair",
  category: "REPAIRS",
  categoryLabel: "Repairs & Maintenance",
  type: "OPERATING",
  typeLabel: "CPA expense (deductible)",
  taxDeductible: true,
  amount: "640.00",
  workType: null,
  hours: null,
  hourlyRate: null,
  paidOn: null,
  documentCount: 0,
  reference: null,
  paymentMethod: null,
  notes: null,
  status: "PENDING_APPROVAL",
  propertyId: "p1",
  property: { id: "p1", name: "Maple Court" },
  unitId: "u1",
  unit: { id: "u1", unitNumber: "4B" },
  vendorId: null,
  maintenanceTicketId: null,
  maintenanceTicket: null,
  vendor: null,
  createdById: "m1",
  createdBy: { id: "m1", name: "Manager" },
  approvedById: null,
  approvedBy: null,
  rejectedById: null,
  rejectedBy: null,
  voidedById: null,
  voidedBy: null,
  approvedAt: null,
  rejectedAt: null,
  voidedAt: null,
  rejectionReason: null,
  voided: false,
  voidReason: null,
  allowedActions: { edit: true, approve: false, reject: false, void: false, delete: true },
  createdAt: "2026-10-01T10:00:00.000Z",
  updatedAt: "2026-10-01T10:00:00.000Z",
};

const parse = (over: Partial<ReturnType<typeof expenseDefaults>>) => expenseSchema.parse({ ...expenseDefaults(saved), ...over });

describe("createExpenseBody", () => {
  it("sends portfolio-wide without propertyId or unit, and the amount as a number", () => {
    const v = expenseSchema.parse({ ...expenseDefaults(), description: "Software", amount: 49.5, category: "OTHER", type: "OPERATING", propertyId: PORTFOLIO, unitId: "u1" });
    const body = createExpenseBody(v);
    expect(body).toMatchObject({ description: "Software", amount: 49.5, category: "OTHER", type: "OPERATING" });
    expect(body).not.toHaveProperty("propertyId");
    expect(body).not.toHaveProperty("unitId");
  });
});

describe("payment method and reference", () => {
  it("accepts Venmo and Zelle and sends the transaction ID as the reference", () => {
    for (const paymentMethod of ["VENMO", "ZELLE"] as const) {
      const body = createExpenseBody(parse({ paymentMethod, reference: " 3847562910384756291 " }));
      expect(body).toMatchObject({ paymentMethod, reference: "3847562910384756291" });
    }
  });
  it("keeps the reference optional, at most 100 characters", () => {
    expect(createExpenseBody(parse({ paymentMethod: "VENMO", reference: "" }))).not.toHaveProperty("reference");
    expect(expenseSchema.safeParse({ ...expenseDefaults(saved), reference: "x".repeat(100) }).success).toBe(true);
    expect(expenseSchema.safeParse({ ...expenseDefaults(saved), reference: "x".repeat(101) }).success).toBe(false);
  });
  it("rejects a method that isn't in the API's list", () => {
    expect(expenseSchema.safeParse({ ...expenseDefaults(saved), paymentMethod: "APPLE_PAY" }).success).toBe(false);
  });
});

describe("expenseChanges", () => {
  it("is empty when nothing changed", () => {
    expect(expenseChanges(parse({}), saved)).toEqual({});
  });

  it("sends the type with a category change, so the server doesn't reset it", () => {
    expect(expenseChanges(parse({ category: "CAPITAL_IMPROVEMENTS", type: "OPERATING" }), saved)).toEqual({ category: "CAPITAL_IMPROVEMENTS", type: "OPERATING" });
    expect(expenseChanges(parse({ type: "CAPITAL" }), saved)).toEqual({ type: "CAPITAL" });
  });

  it("sends the unit with a property change, and null for portfolio-wide", () => {
    expect(expenseChanges(parse({ propertyId: "p2", unitId: "" }), saved)).toEqual({ propertyId: "p2", unitId: null });
    expect(expenseChanges(parse({ propertyId: PORTFOLIO, unitId: "u1" }), saved)).toEqual({ propertyId: null, unitId: null });
  });

  it("clears optional fields with null and compares money in cents", () => {
    const withNotes = { ...saved, notes: "Old", reference: "INV-1" };
    expect(expenseChanges(parse({ notes: "", reference: "", amount: 640 }), withNotes)).toEqual({ notes: null, reference: null });
  });
});

describe("expenseErrorField", () => {
  it("routes property, unit and vendor messages", () => {
    expect(expenseErrorField("Only the Owner can record expenses for all properties")).toBe("propertyId");
    expect(expenseErrorField("Unit u9 is not a unit of this expense's property")).toBe("unitId");
    expect(expenseErrorField('Vendor "Ridgeway" is archived, so it can\'t be picked for an expense. Unarchive it first.')).toBe("vendorId");
    expect(expenseErrorField("amount must be greater than 0")).toBe("amount");
    expect(expenseErrorField("This expense was changed by someone else at the same time. Please retry.")).toBeNull();
  });
});

describe("expenseChanges for an expense from a ticket", () => {
  it("never sends property or unit (they follow the ticket)", () => {
    const linked: Expense = { ...saved, maintenanceTicketId: "t1", maintenanceTicket: { id: "t1", ticketNumber: 1042, title: "Leak" } };
    expect(expenseChanges(expenseSchema.parse({ ...expenseDefaults(linked), propertyId: "p2", unitId: "", notes: "x" }), linked)).toEqual({ notes: "x" });
  });
});

describe("hours × rate, paid on and work type", () => {
  const withHours: Expense = { ...saved, hours: "1.75", hourlyRate: "30.00", amount: "52.50" };

  it("create: both filled sends hours and rate and leaves the amount out", () => {
    const body = createExpenseBody(expenseSchema.parse({ ...expenseDefaults(), description: "TEST handyman", category: "REPAIRS", type: "OPERATING", propertyId: "p1", hours: "1.75", hourlyRate: 30, amount: "" }));
    expect(body).toMatchObject({ hours: 1.75, hourlyRate: 30 });
    expect(body).not.toHaveProperty("amount");
  });
  it("create: work type and paid on when set", () => {
    const body = createExpenseBody(expenseSchema.parse({ ...expenseDefaults(), description: "x", category: "REPAIRS", type: "OPERATING", propertyId: "p1", amount: 10, workType: "PLUMBING", paidOn: "2026-12-01" }));
    expect(body).toMatchObject({ amount: 10, workType: "PLUMBING", paidOn: "2026-12-01" });
  });
  it("needs the amount unless both hours and rate are filled, and both or neither", () => {
    const base = { ...expenseDefaults(), description: "x", category: "REPAIRS", type: "OPERATING", propertyId: "p1" };
    const issues = (over: object) => expenseSchema.safeParse({ ...base, ...over }).error?.issues.map((i) => i.path[0]) ?? [];
    expect(issues({ amount: "" })).toContain("amount");
    expect(issues({ amount: "", hours: "2", hourlyRate: 25 })).toEqual([]);
    expect(issues({ amount: 10, hours: "2" })).toContain("hourlyRate");
    expect(issues({ amount: 10, hourlyRate: 25 })).toContain("hours");
    expect(issues({ amount: 10, hours: "1.234", hourlyRate: 25 })).toContain("hours");
    expect(issues({ amount: 10, hours: "10000", hourlyRate: 25 })).toContain("hours");
  });
  it("edit: changing only the amount sends only the amount (the server clears hours × rate) and is flagged", () => {
    const values = expenseSchema.parse({ ...expenseDefaults(withHours), amount: 45 });
    expect(expenseChanges(values, withHours)).toEqual({ amount: 45 });
    expect(amountClearsHoursRate(expenseDefaults(withHours), withHours)).toBe(false);
    expect(amountClearsHoursRate({ ...expenseDefaults(withHours), amount: 45 }, withHours)).toBe(true);
    expect(amountClearsHoursRate({ ...expenseDefaults(saved), amount: 45 }, saved)).toBe(false);
  });
  it("edit: changing hours or rate sends both and no amount", () => {
    const values = expenseSchema.parse({ ...expenseDefaults(withHours), hours: "2", amount: 60 });
    expect(expenseChanges(values, withHours)).toEqual({ hours: 2, hourlyRate: 30 });
  });
  it("edit: clearing both sends nulls and keeps the amount", () => {
    const values = expenseSchema.parse({ ...expenseDefaults(withHours), hours: "", hourlyRate: "" });
    expect(expenseChanges(values, withHours)).toEqual({ hours: null, hourlyRate: null });
  });
  it("edit: paid on and work type set and cleared", () => {
    expect(expenseChanges(parse({ paidOn: "2026-12-02", workType: "LAWN" }), saved)).toEqual({ paidOn: "2026-12-02", workType: "LAWN" });
    const paid: Expense = { ...saved, paidOn: "2026-12-02", workType: "LAWN" };
    expect(expenseChanges(expenseSchema.parse({ ...expenseDefaults(paid), paidOn: "", workType: "" }), paid)).toEqual({ paidOn: null, workType: null });
  });
  it("routes hours and rate messages to their fields", () => {
    expect(expenseErrorField("hours and hourlyRate must be sent together (or both cleared with null)")).toBe("hours");
    expect(expenseErrorField("hourlyRate must be greater than 0")).toBe("hourlyRate");
    expect(expenseErrorField("amount must equal hours × hourlyRate (1.75 × 30.00 = 52.50)")).toBe("amount");
    expect(expenseErrorField("paidOn must be a valid date")).toBe("paidOn");
  });
});
