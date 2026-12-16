import { describe, expect, it } from "vitest";
import { portfolioTotals, totalStartedRentCents } from "@/features/properties/portfolio";
import { activeRentCentsByProperty, countUnits, occupancy } from "@/features/properties/stats";
import type { Lease } from "@/types/lease";
import type { Property } from "@/types/property";
import type { Unit, UnitStatus } from "@/types/unit";

const TODAY = "2026-12-16";
const property = (id: string, purchasePrice: string | null) => ({ id, purchasePrice }) as Property;
const lease = (propertyId: string, rent: string, over: Partial<Lease> = {}) =>
  ({ status: "ACTIVE", startDate: "2026-01-01", rent, paymentFrequency: "MONTHLY", unit: { id: "u", unitNumber: "1", property: { id: propertyId, name: "" } }, ...over }) as Lease;

describe("portfolioTotals", () => {
  const properties = [property("a", "200000.00"), property("b", "100000.50"), property("c", null)];

  it("total purchase price: only properties with one", () => {
    const t = portfolioTotals(properties, [], TODAY);
    expect(t).toMatchObject({ propertyCount: 3, withoutPrice: 1, purchaseCents: 30_000_050 });
  });

  it("monthly rent: ACTIVE leases that have started", () => {
    const t = portfolioTotals(
      properties,
      [
        lease("a", "1000.10"),
        lease("c", "500.20"),
        lease("a", "9000.00", { startDate: "2027-01-01" }),
        lease("a", "9000.00", { status: "DRAFT", startDate: null }),
        lease("a", "9000.00", { status: "ENDED" }),
        lease("b", "100.00", { startDate: TODAY }),
      ],
      TODAY,
    );
    expect(t.monthlyCents).toBe(160_030);
    expect(t.yearlyCents).toBe(1_920_360);
  });

  it("a weekly rent counts as a month's worth", () => {
    expect(portfolioTotals(properties, [lease("a", "300.00", { paymentFrequency: "WEEKLY" })], TODAY).monthlyCents).toBe(130_000);
  });

  it("gross yield: a property without a price adds neither its rent nor a price", () => {
    const t = portfolioTotals([property("a", "120000.00"), property("c", null)], [lease("a", "950.00"), lease("c", "5000.00")], TODAY);
    expect(t).toMatchObject({ grossYield: 9.5, yieldCount: 1 });
  });

  it("a priced property without rent still counts in the yield", () => {
    expect(portfolioTotals([property("a", "120000.00"), property("b", "120000.00")], [lease("a", "1000.00")], TODAY)).toMatchObject({ grossYield: 5, yieldCount: 2 });
  });

  it("no price at all: no total and no yield; $0.00 is a price but gives no yield", () => {
    expect(portfolioTotals([property("c", null)], [lease("c", "500.00")], TODAY)).toMatchObject({ purchaseCents: null, grossYield: null, yieldCount: 0 });
    expect(portfolioTotals([property("z", "0.00")], [lease("z", "500.00")], TODAY)).toMatchObject({ purchaseCents: 0, withoutPrice: 0, grossYield: null });
  });
});

it("a property's own monthly rent leaves out a lease that hasn't started, like the total", () => {
  const leases = [lease("a", "1000.00"), lease("a", "2000.00", { startDate: "2027-01-01" }), lease("b", "300.00", { paymentFrequency: "WEEKLY" })];
  const byProperty = activeRentCentsByProperty(leases, TODAY);
  expect(byProperty.get("a")).toBe(100_000);
  expect(byProperty.get("b")).toBe(130_000);
  expect(portfolioTotals([], leases, TODAY).monthlyCents).toBe(230_000);
});

it("totalStartedRentCents (the Leases page's Monthly rent card): only ACTIVE leases that have started", () => {
  const leases = [
    lease("a", "1000.50"),
    lease("b", "500.25", { startDate: TODAY }),
    lease("a", "2000.00", { startDate: "2026-12-17" }),
    lease("a", "9000.00", { status: "DRAFT", startDate: null, rent: null }),
    lease("a", "9000.00", { status: "TERMINATED" }),
  ];
  expect(totalStartedRentCents(leases, TODAY)).toBe(150_075);
  expect(totalStartedRentCents([], TODAY)).toBe(0);
});

describe("portfolio occupancy", () => {
  const rate = (...statuses: UnitStatus[]) => occupancy(countUnits(statuses.map((status) => ({ status }) as Unit)));

  it("a reserved, vacant or under maintenance unit isn't occupied", () => {
    expect(rate("OCCUPIED", "OCCUPIED", "OCCUPIED", "RESERVED")).toBe(75);
    expect(rate("OCCUPIED", "VACANT", "UNDER_MAINTENANCE")).toBe(33.3);
    expect(rate()).toBeNull();
  });
});
