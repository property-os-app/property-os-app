import { describe, expect, it, vi, afterEach, beforeEach } from "vitest";
import { balanceCents, buildTenantRows, coTenantUnitLine, currentLease, hasBalance, outstanding, preferredContactText, recentMoveOuts, rentLease, tenantSearchText } from "@/features/tenants/stats";
import type { Lease } from "@/types/lease";
import type { TenantListItem } from "@/types/tenant";

const lease = (over: Partial<Lease> = {}) =>
  ({
    id: "l1",
    status: "ENDED",
    isHistorical: false,
    startDate: "2026-01-01",
    endDate: "2026-12-31",
    endedOn: null,
    cancelledOn: null,
    balance: "0.00",
    tenants: [{ id: "t1", fullName: "Ann", email: "ann@example.com", isPrimary: true }],
    ...over,
  }) as Lease;

const cancelled = (over: Partial<Lease> = {}) => lease({ id: "cancelled", startDate: "2027-01-01", endDate: "2027-12-31", cancelledOn: "2026-11-20", ...over });

describe("currentLease", () => {
  it("the closed lease that really ended last", () => {
    const early = lease({ id: "early", endDate: "2027-06-30", endedOn: "2026-03-01" });
    const late = lease({ id: "late", endDate: "2026-06-30", endedOn: "2026-06-30" });
    expect(currentLease([early, late], "t1")?.id).toBe("late");
  });

  it("a cancelled lease never wins over one that ran", () => {
    expect(currentLease([cancelled(), lease({ id: "ran", endDate: "2020-12-31" })], "t1")?.id).toBe("ran");
    expect(currentLease([cancelled()], "t1")?.id).toBe("cancelled");
  });

  it("active, then draft, come first", () => {
    const active = lease({ id: "active", status: "ACTIVE" });
    expect(currentLease([cancelled(), lease({ endedOn: "2026-11-01" }), active], "t1")?.id).toBe("active");
    expect(currentLease([lease({ endedOn: "2026-11-01" }), lease({ id: "draft", status: "DRAFT" })], "t1")?.id).toBe("draft");
  });
});

describe("tenants without an email or phone", () => {
  it("search text keeps the name and skips the missing ones", () => {
    const [row] = buildTenantRows([{ id: "t1", fullName: "Ann", email: null, phone: null } as TenantListItem], []);
    expect(tenantSearchText(row)).toEqual(["Ann", null, null]);
  });

  it("the preferred contact says when it isn't there", () => {
    expect(preferredContactText({ email: null, phone: "555", preferredContactMethod: "EMAIL" })).toBe("Email (no email on file)");
    expect(preferredContactText({ email: "a@b.co", phone: null, preferredContactMethod: "EMAIL" })).toBe("Email");
    expect(preferredContactText({ email: "a@b.co", phone: null, preferredContactMethod: "PHONE" })).toMatch(/\(no phone on file\)$/);
  });
});

describe("recentMoveOuts", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date("2026-11-25T12:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const count = (...leases: Lease[]) => recentMoveOuts(buildTenantRows([{ id: "t1", fullName: "Ann" } as TenantListItem], leases));

  it("by the day it ended, not the planned end", () => {
    expect(count(lease({ endedOn: "2026-11-10" }))).toBe(1);
    expect(count(lease({ status: "TERMINATED", endedOn: "2026-11-25" }))).toBe(1);
    expect(count(lease({ endDate: "2026-11-10", endedOn: "2026-08-01" }))).toBe(0);
  });

  it("by the end date when the day isn't recorded", () => {
    expect(count(lease({ endDate: "2026-11-10" }))).toBe(1);
    expect(count(lease({ endDate: "2026-12-31" }))).toBe(0);
    expect(count(lease({ endDate: "2026-10-01" }))).toBe(0);
  });

  it("never a cancelled, old or active lease", () => {
    expect(count(cancelled())).toBe(0);
    expect(count(cancelled({ endDate: "2026-11-20", startDate: "2026-11-19" }))).toBe(0);
    expect(count(lease({ isHistorical: true, endDate: "2026-11-10" }))).toBe(0);
    expect(count(lease({ status: "ACTIVE", endDate: "2026-11-10" }))).toBe(0);
  });

  it("a later cancelled lease doesn't hide a real move-out", () => {
    expect(count(cancelled(), lease({ endedOn: "2026-11-10" }))).toBe(1);
  });
});

describe("co-tenants never carry money", () => {
  const people = [
    { id: "t1", fullName: "Ann" },
    { id: "t2", fullName: "Bo" },
  ] as TenantListItem[];
  const both = [
    { id: "t1", fullName: "Ann", email: null, isPrimary: true },
    { id: "t2", fullName: "Bo", email: null, isPrimary: false },
  ];
  const shared = lease({ status: "ACTIVE", balance: "500.00", tenants: both });

  it("only the main tenant has the balance; the total counts the lease once", () => {
    const rows = buildTenantRows(people, [shared]);
    expect(rows.map((r) => [r.tenant.id, r.coTenant, hasBalance(r), r.paying.map((l) => l.id)])).toEqual([
      ["t1", false, true, ["l1"]],
      ["t2", true, false, []],
    ]);
    expect(outstanding(rows)).toEqual({ count: 1, totalCents: 50000 });
  });

  it("a lease where they are the main tenant wins over an earlier-ending one where they are a co-tenant", () => {
    const own = lease({ id: "own", status: "ACTIVE", endDate: "2027-12-31", tenants: [{ ...both[1], isPrimary: true }] });
    const bo = buildTenantRows(people, [shared, own]).find((r) => r.tenant.id === "t2")!;
    expect([bo.current?.id, bo.coTenant]).toEqual(["own", false]);
  });

  it("several leases as main tenant: the total of all, the worst rent status, each lease once in the KPI", () => {
    const mine = (id: string, balance: string, over: Partial<Lease> = {}) => lease({ id, status: "ACTIVE", balance, tenants: [both[0]], ...over });
    const leases = [mine("a", "0.00"), mine("b", "2850.10", { oldestUnpaidDueDate: "2020-01-01" }), mine("c", "2770.20"), mine("old", "99.00", { status: "ENDED" })];
    const ann = buildTenantRows(people, leases).find((r) => r.tenant.id === "t1")!;
    expect(ann.paying.map((l) => l.id)).toEqual(["a", "b", "c"]);
    expect([balanceCents(ann), rentLease(ann)?.id]).toEqual([562030, "b"]);
    expect(outstanding([ann])).toEqual({ count: 1, totalCents: 562030 });
  });

  it("a credit on one lease doesn't lower what is owed on another", () => {
    const rows = buildTenantRows(people, [lease({ id: "a", status: "ACTIVE", balance: "-50.00", tenants: [both[0]] }), lease({ id: "b", status: "ACTIVE", balance: "80.00", tenants: [both[0]] })]);
    expect(outstanding(rows)).toEqual({ count: 1, totalCents: 8000 });
  });

  it("the unit line says when the lease isn't active", () => {
    const unit = { id: "u1", unitNumber: "4B", property: { id: "p1", name: "Maple Court" } };
    expect(coTenantUnitLine({ ...shared, unit })).toBe("Unit 4B, Maple Court");
    expect(coTenantUnitLine({ ...shared, unit, status: "ENDED" })).toBe("Unit 4B, Maple Court · Ended");
    expect(coTenantUnitLine(undefined)).toBe("No lease");
  });
});
