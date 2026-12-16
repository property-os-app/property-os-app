import { describe, expect, it } from "vitest";
import { leaseSection, matchStatus, statusFilters } from "@/features/leases/listSections";
import type { Lease } from "@/types/lease";

const lease = (over: Partial<Lease>) =>
  ({
    leaseNumber: "LSE-2026-001",
    status: "ACTIVE",
    signatureStatus: "SIGNED",
    cancelledOn: null,
    isHistorical: false,
    endingSoon: false,
    unit: { id: "u", unitNumber: "4B", property: { id: "p", name: "Maple Court" } },
    tenants: [{ id: "t", fullName: "Olivia Reed", email: null, isPrimary: true }],
    ...over,
  }) as Lease;

describe("leaseSection", () => {
  it("DRAFT and ACTIVE are current, also not started or past the end date", () => {
    expect(leaseSection(lease({ status: "DRAFT" }))).toBe("current");
    expect(leaseSection(lease({ startDate: "2999-01-01" }))).toBe("current");
    expect(leaseSection(lease({ endDate: "2020-01-01" }))).toBe("current");
  });

  it("ENDED and TERMINATED are archived, also cancelled and old leases", () => {
    expect(leaseSection(lease({ status: "ENDED" }))).toBe("archive");
    expect(leaseSection(lease({ status: "TERMINATED" }))).toBe("archive");
    expect(leaseSection(lease({ status: "TERMINATED", cancelledOn: "2026-11-25" }))).toBe("archive");
    expect(leaseSection(lease({ status: "ENDED", isHistorical: true }))).toBe("archive");
  });
});

it("every archived lease matches exactly one status filter besides All", () => {
  const archived = [
    lease({ status: "ENDED" }),
    lease({ status: "TERMINATED" }),
    lease({ status: "ENDED", cancelledOn: "2026-11-25" }),
    lease({ status: "TERMINATED", cancelledOn: "2026-11-25" }),
    lease({ status: "ENDED", isHistorical: true }),
  ];
  for (const l of archived) {
    expect(statusFilters.filter((f) => f.value !== "all" && matchStatus(l, f.value))).toHaveLength(1);
  }
});
