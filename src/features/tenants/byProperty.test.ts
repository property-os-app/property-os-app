import { describe, expect, it } from "vitest";
import { buildTenantsByProperty, filterTenantsByProperty, unitFacts, type TenantsByPropertyData } from "@/features/tenants/byProperty";
import { buildTenantRows, hasBalance, type TenantRow } from "@/features/tenants/stats";
import { byPropertyLayoutOf } from "@/features/tenants/byPropertyLayouts";
import { tenantsViewOf, tenantsViewParams } from "@/features/tenants/viewParam";
import type { Lease } from "@/types/lease";
import type { Property } from "@/types/property";
import type { TenantListItem } from "@/types/tenant";
import type { Unit } from "@/types/unit";

const TODAY = "2026-12-16";

const property = (id: string, name: string) => ({ id, name, street: "12 Main St", city: "Albany", state: "NY", zip: "12207" }) as Property;
const unit = (id: string, propertyId: string, unitNumber: string, status: Unit["status"] = "VACANT") => ({ id, propertyId, unitNumber, status }) as Unit;
const tenant = (id: string, fullName: string) => ({ id, fullName, email: null, phone: null }) as TenantListItem;

const properties = [property("p2", "Oak House"), property("p1", "Maple Court")];
const units = [unit("u10", "p1", "10"), unit("u2", "p1", "2", "OCCUPIED"), unit("o1", "p2", "1", "RESERVED")];
const tenants = [tenant("ann", "Ann"), tenant("bo", "Bo"), tenant("cy", "Cy"), tenant("dee", "Dee")];

/** `people`: the main tenant first, then co-tenants. */
const lease = (id: string, people: string[], over: Partial<Lease> = {}) =>
  ({
    id,
    unitId: "u2",
    status: "ACTIVE",
    startDate: "2026-01-01",
    endDate: "2026-12-31",
    endedOn: null,
    cancelledOn: null,
    balance: "0.00",
    unit: { id: "u2", unitNumber: "2", property: { id: "p1", name: "Maple Court" } },
    tenants: people.map((p, i) => ({ id: p, fullName: p, email: null, isPrimary: i === 0 })),
    ...over,
  }) as Lease;

const build = (leases: Lease[], scope: string | null = null) => buildTenantsByProperty(buildTenantRows(tenants, leases), units, properties, scope, TODAY);

/** "Maple Court/2: Ann+Bo,Cy" per unit, then the names with no unit. */
const outline = (d: TenantsByPropertyData) => [
  ...d.properties.flatMap((p) =>
    p.units.map((u) => `${p.property.name}/${u.unit.unitNumber}: ${u.households.map((h) => `${h.main?.tenant.fullName ?? "-"}+${h.coTenants.map((c) => c.tenant.fullName).join(",")}`).join(" | ") || "vacant"}`),
  ),
  `none: ${d.noUnit.map((r) => r.tenant.fullName).join(",")}`,
];

describe("buildTenantsByProperty", () => {
  it("properties A to Z, units in natural order, main tenant then co-tenants, vacant units, no current unit", () => {
    const data = build([lease("l1", ["ann", "bo", "cy"])]);
    expect(outline(data)).toEqual(["Maple Court/2: Ann+Bo,Cy", "Maple Court/10: vacant", "Oak House/1: vacant", "none: Dee"]);
    expect(data.properties[0].property.id).toBe("p1");
  });

  it("drafts and ended leases leave the unit vacant and the tenant with no current unit", () => {
    expect(outline(build([lease("l1", ["ann"], { status: "DRAFT" }), lease("l2", ["bo"], { status: "ENDED" })]))).toContain("none: Ann,Bo,Cy,Dee");
  });

  it("a renewal of the same people shows once; new people starting later show with their start date", () => {
    const now = lease("now", ["ann", "bo"]);
    const next = { startDate: "2027-01-01", endDate: "2027-12-31" };
    expect(build([now, lease("renewal", ["ann", "bo"], next)]).properties[0].units[0].households.map((h) => h.lease.id)).toEqual(["now"]);
    const households = build([lease("new", ["cy"], next), now]).properties[0].units[0].households;
    expect(households.map((h) => [h.lease.id, h.startsOn])).toEqual([
      ["now", null],
      ["new", "2027-01-01"],
    ]);
  });

  it("shows each person with the lease of that unit", () => {
    const other = lease("l2", ["bo"], { unitId: "o1", unit: { id: "o1", unitNumber: "1", property: { id: "p2", name: "Oak House" } } });
    const data = build([lease("l1", ["ann", "bo"]), other]);
    expect(outline(data).slice(0, 3)).toEqual(["Maple Court/2: Ann+Bo", "Maple Court/10: vacant", "Oak House/1: Bo+"]);
    expect(data.properties[0].units[0].households[0].coTenants[0]).toMatchObject({ coTenant: true, current: { id: "l1" }, paying: [] });
  });

  it("one property (scope): only it, and only the tenants whose last lease was there", () => {
    expect(outline(build([lease("l1", ["ann"], { status: "ENDED" })], "p1"))).toEqual(["Maple Court/2: vacant", "Maple Court/10: vacant", "none: Ann"]);
  });
});

describe("filterTenantsByProperty", () => {
  const data = build([lease("l1", ["ann", "bo"], { balance: "50.00" }), lease("l2", ["cy"], { status: "ENDED", balance: "20.00" })]);
  const all = () => true;
  const run = (search: string, matches: (r: TenantRow) => boolean = all, filtering = false) => outline(filterTenantsByProperty(data, { search, matches, filtering }));

  it("a match on a co-tenant keeps the main tenant", () => {
    expect(run("bo")).toEqual(["Maple Court/2: Ann+Bo", "none: "]);
  });

  it("finds units, properties and vacant units", () => {
    expect(run("unit 10")).toEqual(["Maple Court/10: vacant", "none: "]);
    expect(run("oak")).toEqual(["Oak House/1: vacant", "none: "]);
    expect(run("vacant")).toEqual(["Maple Court/10: vacant", "Oak House/1: vacant", "none: "]);
  });

  it("a filter hides vacant units; has balance keeps former tenants who owe", () => {
    expect(run("", hasBalance, true)).toEqual(["Maple Court/2: Ann+Bo", "none: Cy"]);
  });
});

describe("unitFacts", () => {
  const u = { unitType: "TWO_BED", bathrooms: 1, floorArea: 850, monthlyRent: "1450.00" } as Unit;

  it("the lease's rent when occupied, else the listed rent", () => {
    const households = [{ lease: lease("l1", ["ann"], { rent: "2850.00" }), coTenants: [], startsOn: null }];
    expect(unitFacts({ unit: u, households })).toBe("2 beds · 1 bath · 850 sq ft · Rent $2,850.00");
    expect(unitFacts({ unit: u, households: [] })).toBe("2 beds · 1 bath · 850 sq ft · Listed rent $1,450.00");
  });

  it("one bed, and a studio", () => {
    const bare = { ...u, bathrooms: null, floorArea: null, monthlyRent: null };
    expect(unitFacts({ unit: { ...bare, unitType: "ONE_BED", bathrooms: 2 }, households: [] })).toBe("1 bed · 2 baths");
    expect(unitFacts({ unit: { ...bare, unitType: "STUDIO" }, households: [] })).toBe("Studio");
  });

  it("only what is set", () => {
    expect(unitFacts({ unit: { ...u, bathrooms: null, floorArea: null, monthlyRent: null }, households: [] })).toBe("2 beds");
  });
});

describe("tenants view in the URL", () => {
  it("a valid ?view= wins, else the saved view", () => {
    expect([tenantsViewOf("property", "table"), tenantsViewOf("cards", "property"), tenantsViewOf("table", "cards")]).toEqual(["property", "cards", "table"]);
    expect([tenantsViewOf(null, "property"), tenantsViewOf(null, "table"), tenantsViewOf("x", "cards")]).toEqual(["property", "table", "cards"]);
  });

  it("switching keeps the search and filters and drops the page", () => {
    const to = tenantsViewParams(new URLSearchParams("q=ann&lease=active&page=2"), "property");
    expect(to.toString()).toBe("q=ann&lease=active&view=property");
    expect(tenantsViewParams(to, "cards").toString()).toBe("q=ann&lease=active&view=cards");
    expect(tenantsViewParams(new URLSearchParams("view=property&layout=2"), "table").toString()).toBe("view=table");
  });

  it("a valid ?layout= wins, else the saved design, else the first", () => {
    const pick = (param: string | null, saved: string) => byPropertyLayoutOf(param, saved).id;
    expect([pick("2", "1"), pick("1", "2"), pick(null, "2"), pick("9", "2"), pick(null, "9")]).toEqual(["2", "1", "2", "2", "1"]);
  });
});
