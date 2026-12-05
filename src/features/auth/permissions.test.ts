import { describe, expect, it } from "vitest";
import { can, canManageDocuments, roleLabel, toSidebarRole, type Action } from "@/features/auth/permissions";
import type { Me } from "@/types/auth";

const ACTIONS: Action[] = [
  "property.create",
  "property.edit",
  "property.delete",
  "manager.assign",
  "unit.create",
  "unit.edit",
  "unit.delete",
  "tenant.create",
  "tenant.edit",
  "tenant.delete",
  "lease.create",
  "lease.edit",
  "charge.create",
  "payment.create",
  "payment.manage",
  "entry.void",
  "deposit.settle",
  "template.manage",
  "vendor.manage",
  "expense.record",
  "expense.approve",
  "ticket.manage",
  "ticket.cancel",
  "access.manage",
  "billing.manage",
];

const ALL_KEYS = ["properties.create", "properties.edit", "units.create_edit", "units.delete", "tenants.create_edit", "tenants.delete", "leases.manage", "templates.manage", "money.record", "money.void", "vendors.manage", "expenses.record", "expenses.approve", "maintenance.manage", "maintenance.cancel"];

const user = (role: Me["role"], permissions: string[] = []): Pick<Me, "role" | "permissions"> => ({ role, permissions });

describe("can", () => {
  it("OWNER can do everything, even with no keys", () => {
    for (const a of ACTIONS) expect(can(user("OWNER"), a)).toBe(true);
  });

  it("TENANT can do nothing, even with keys", () => {
    for (const a of ACTIONS) expect(can(user("TENANT", ALL_KEYS), a)).toBe(false);
  });

  it("a manager with no keys can do nothing", () => {
    for (const a of ACTIONS) expect(can(user("PROPERTY_MANAGER"), a)).toBe(false);
  });

  it("a manager needs the matching key", () => {
    const m = user("PROPERTY_MANAGER", ["units.create_edit", "money.record"]);
    expect(can(m, "unit.create")).toBe(true);
    expect(can(m, "unit.edit")).toBe(true);
    expect(can(m, "unit.delete")).toBe(false);
    expect(can(m, "charge.create")).toBe(true);
    expect(can(m, "payment.create")).toBe(true);
    expect(can(m, "entry.void")).toBe(false);
    expect(can(m, "tenant.edit")).toBe(false);
    // Off by default for managers: leases.manage alone doesn't grant template writes.
    expect(can(user("PROPERTY_MANAGER", ["leases.manage"]), "template.manage")).toBe(false);
    // Recording expenses doesn't grant approving them.
    expect(can(user("PROPERTY_MANAGER", ["expenses.record"]), "expense.approve")).toBe(false);
    // Managing tickets doesn't grant cancelling them (off by default).
    expect(can(user("PROPERTY_MANAGER", ["maintenance.manage"]), "ticket.cancel")).toBe(false);
  });

  it("each action maps to its key", () => {
    const pairs: [Action, string][] = [
      ["property.create", "properties.create"],
      ["property.edit", "properties.edit"],
      ["tenant.create", "tenants.create_edit"],
      ["tenant.delete", "tenants.delete"],
      ["lease.create", "leases.manage"],
      ["lease.edit", "leases.manage"],
      ["entry.void", "money.void"],
      ["deposit.settle", "money.record"],
      ["template.manage", "templates.manage"],
      ["vendor.manage", "vendors.manage"],
      ["expense.record", "expenses.record"],
      ["expense.approve", "expenses.approve"],
      ["ticket.manage", "maintenance.manage"],
      ["ticket.cancel", "maintenance.cancel"],
    ];
    for (const [action, key] of pairs) expect(can(user("PROPERTY_MANAGER", [key]), action)).toBe(true);
  });

  it("OWNER-only actions stay off for a manager with every key", () => {
    const m = user("PROPERTY_MANAGER", ALL_KEYS);
    expect(can(m, "property.delete")).toBe(false);
    expect(can(m, "manager.assign")).toBe(false);
    expect(can(m, "access.manage")).toBe(false);
    // Billing settings and "Run billing now" are Owner only, never a switch.
    expect(can(user("PROPERTY_MANAGER", ALL_KEYS), "billing.manage")).toBe(false);
    // Editing, deleting and refunding payments: Owner only (no key; a manager gets 403).
    expect(can(m, "payment.manage")).toBe(false);
  });

  it("unknown keys grant nothing", () => {
    for (const a of ACTIONS) expect(can(user("PROPERTY_MANAGER", ["reports.view"]), a)).toBe(false);
  });
});

describe("roles", () => {
  it("toSidebarRole", () => {
    expect(toSidebarRole("OWNER")).toBe("admin");
    expect(toSidebarRole("PROPERTY_MANAGER")).toBe("manager");
  });
  it("roleLabel gives a display name", () => {
    expect(roleLabel("OWNER")).toBe("Owner");
    expect(roleLabel("PROPERTY_MANAGER")).toBe("Property Manager");
  });
});

describe("canManageDocuments", () => {
  it("a refund's files are Owner only, even with every key", () => {
    expect(canManageDocuments(user("PROPERTY_MANAGER", ALL_KEYS), "refunds")).toBe(false);
  });

  it("OWNER manages every owner type; TENANT none", () => {
    for (const owner of ["leases", "tenants", "units", "properties", "payments", "refunds"] as const) {
      expect(canManageDocuments(user("OWNER"), owner)).toBe(true);
      expect(canManageDocuments(user("TENANT", ["leases.manage"]), owner)).toBe(false);
    }
  });

  it("a manager needs the owner record's edit key", () => {
    const m = user("PROPERTY_MANAGER", ["leases.manage", "units.create_edit"]);
    expect(canManageDocuments(m, "leases")).toBe(true);
    expect(canManageDocuments(m, "units")).toBe(true);
    expect(canManageDocuments(m, "tenants")).toBe(false);
    expect(canManageDocuments(m, "properties")).toBe(false);
    expect(canManageDocuments(user("PROPERTY_MANAGER", ["tenants.create_edit", "properties.edit"]), "tenants")).toBe(true);
    expect(canManageDocuments(user("PROPERTY_MANAGER", ["properties.edit"]), "properties")).toBe(true);
    expect(canManageDocuments(m, "payments")).toBe(false);
    expect(canManageDocuments(user("PROPERTY_MANAGER", ["money.record"]), "payments")).toBe(true);
  });
});
