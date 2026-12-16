import { describe, expect, it } from "vitest";
import { countUnits, propertyStatus } from "@/features/properties/stats";
import type { Unit, UnitStatus } from "@/types/unit";

const badge = (...statuses: UnitStatus[]) => propertyStatus(countUnits(statuses.map((status) => ({ status }) as Unit)));

describe("propertyStatus", () => {
  it("a reserved unit doesn't count as occupied", () => {
    expect(badge("OCCUPIED", "RESERVED")).toEqual({ tone: "info", label: "1 reserved" });
    expect(badge("RESERVED", "RESERVED").label).toBe("2 reserved");
  });

  it("neither does a vacant unit or one under maintenance; vacant comes first", () => {
    expect(badge("OCCUPIED", "VACANT", "RESERVED", "UNDER_MAINTENANCE").label).toBe("1 vacant");
    expect(badge("OCCUPIED", "RESERVED", "UNDER_MAINTENANCE").label).toBe("1 under maintenance");
  });

  it("fully occupied only when every unit is occupied", () => {
    expect(badge("OCCUPIED", "OCCUPIED")).toEqual({ tone: "success", label: "Fully occupied" });
    expect(badge().label).toBe("No units");
  });
});
