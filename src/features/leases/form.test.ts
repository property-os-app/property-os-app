import { describe, expect, it } from "vitest";
import { additionalTermsLock, createBody, defaults, schema, serverErrorStep, stepOf, updateBody } from "@/features/leases/form";
import { ApiError } from "@/lib/api";
import type { Lease } from "@/types/lease";

const lease: Lease = {
  id: "l1",
  leaseNumber: "LSE-2026-006",
  unitId: "u1",
  status: "ACTIVE",
  signatureStatus: "SIGNED",
  startDate: "2026-01-01",
  endDate: "2026-12-31",
  endedOn: null,
  cancelledOn: null,
  paymentFrequency: "MONTHLY",
  rent: "1200.00",
  deposit: "1200.00",
  petDeposit: "300.00",
  depositStatus: "HELD",
  lateFeeAmount: "0.00",
  lateFeeGraceDays: 5,
  rentDueDay: 1,
  autoRenew: false,
  isHistorical: false,
  tags: [],
  notes: null,
  templateVersionId: null,
  createdById: "u",
  createdAt: "",
  updatedAt: "",
  unit: { id: "u1", unitNumber: "4B", property: { id: "p1", name: "Oak" } },
  template: null,
  tenants: [{ id: "t1", fullName: "Ana", email: null, isPrimary: true }],
  termMonths: 12,
  endingSoon: false,
  balance: "0.00",
  oldestUnpaidDueDate: null,
  warnings: [],
};

const parse = (over: Partial<ReturnType<typeof defaults>> = {}, from: Lease = lease) => schema.parse({ ...defaults({ lease: from }), ...over });

describe("pet deposit", () => {
  it("is on the Deposit step", () => {
    expect(stepOf("petDeposit")).toBe(2);
  });

  it("is prefilled from the lease and unchanged means not sent", () => {
    expect(defaults({ lease }).petDeposit).toBe(300);
    expect(updateBody(parse(), lease)).toEqual({});
  });

  it("is sent when changed, and null when cleared (DRAFT and ACTIVE)", () => {
    expect(updateBody(parse({ petDeposit: 350 }), lease)).toEqual({ petDeposit: 350 });
    expect(updateBody(parse({ petDeposit: "" }), lease)).toEqual({ petDeposit: null });
    expect(updateBody(parse({ petDeposit: "" }), { ...lease, status: "DRAFT" })).toEqual({ petDeposit: null });
  });

  it("is locked once the lease has ended", () => {
    expect(updateBody(parse({ petDeposit: 999 }, { ...lease, status: "ENDED" }), { ...lease, status: "ENDED" })).toEqual({});
  });

  it("is only sent on create when filled", () => {
    expect(createBody(parse({ petDeposit: 250 }), false).petDeposit).toBe(250);
    expect(createBody(parse({ petDeposit: "" }), false)).not.toHaveProperty("petDeposit");
  });

  it("can be at most $9,999,999,999.99", () => {
    expect(schema.safeParse({ ...defaults({ lease }), petDeposit: 10_000_000_000 }).success).toBe(false);
  });
});

describe("additional terms", () => {
  const open: Lease = { ...lease, signatureStatus: "PENDING", additionalTerms: "Tenant mows the lawn.\nNo smoking." };

  it("is on the Terms step, and the signed 409 goes there too", () => {
    expect(stepOf("additionalTerms")).toBe(1);
    const err = new ApiError(409, ["Lease LSE-2026-006 is signed; its additional terms can't be changed"]);
    expect(serverErrorStep(err, 3)).toBe(1);
  });

  it("starts from the lease and is only sent on create when filled", () => {
    expect(defaults({ lease: open }).additionalTerms).toBe("Tenant mows the lawn.\nNo smoking.");
    expect(defaults({}).additionalTerms).toBe("");
    expect(createBody(parse({ additionalTerms: "  Lawn care\n" }), false).additionalTerms).toBe("Lawn care");
    expect(createBody(parse({ additionalTerms: "   " }), false)).not.toHaveProperty("additionalTerms");
  });

  it("is sent only when changed; cleared = null", () => {
    expect(updateBody(parse({}, open), open)).toEqual({});
    expect(updateBody(parse({ additionalTerms: "Tenant mows the lawn.\nNo smoking.  " }, open), open)).toEqual({});
    expect(updateBody(parse({ additionalTerms: "Pets allowed." }, open), open)).toEqual({ additionalTerms: "Pets allowed." });
    expect(updateBody(parse({ additionalTerms: "" }, open), open)).toEqual({ additionalTerms: null });
  });

  it("is never sent while signed or closed, or when the old value is unknown (a list row)", () => {
    expect(updateBody(parse({ additionalTerms: "x" }, lease), lease)).toEqual({});
    const ended: Lease = { ...open, status: "ENDED" };
    expect(updateBody(parse({ additionalTerms: "x" }, ended), ended)).toEqual({});
    const row: Lease = { ...open, additionalTerms: undefined };
    expect(updateBody(parse({ additionalTerms: "x" }, row), row)).toEqual({});
  });

  it("says why it is locked", () => {
    expect(additionalTermsLock(undefined)).toBeNull();
    expect(additionalTermsLock(open)).toBeNull();
    expect(additionalTermsLock({ ...open, status: "DRAFT", signatureStatus: "NOT_SENT" })).toBeNull();
    expect(additionalTermsLock(lease)).toMatch(/^Signed leases/);
    expect(additionalTermsLock({ ...open, status: "TERMINATED" })).toMatch(/closed/);
  });

  it("max 20,000 characters after trimming, and no {{ }} fields", () => {
    expect(schema.safeParse({ ...defaults({}), unitId: "u", additionalTerms: "a".repeat(20_000) + "  " }).success).toBe(true);
    expect(schema.safeParse({ ...defaults({}), unitId: "u", additionalTerms: "a".repeat(20_001) }).success).toBe(false);
    expect(schema.safeParse({ ...defaults({}), unitId: "u", additionalTerms: "Rent {{ lease.rent }}" }).success).toBe(false);
    expect(schema.safeParse({ ...defaults({}), unitId: "u", additionalTerms: "Braces {{}} are text" }).success).toBe(true);
  });
});
