import { describe, expect, it } from "vitest";
import { actionLabel, buttonLabel } from "@/features/maintenance/ticketMenu";
import type { MaintenanceTicket } from "@/types/maintenance";

const ticket = (status: MaintenanceTicket["status"], vendor: MaintenanceTicket["vendor"] = null) => ({ status, vendor }) as MaintenanceTicket;

describe("buttonLabel (drawer footer)", () => {
  it("names the object, so the row reads the same way", () => {
    expect(buttonLabel("edit", ticket("OPEN"))).toBe("Edit ticket");
    expect(buttonLabel("assign", ticket("OPEN"))).toBe("Assign vendor");
    expect(buttonLabel("assign", ticket("ASSIGNED", { id: "v1", name: "Ace" } as MaintenanceTicket["vendor"]))).toBe("Reassign vendor");
    expect(buttonLabel("resolve", ticket("IN_PROGRESS"))).toBe("Resolve ticket");
    expect(buttonLabel("reopen", ticket("RESOLVED"))).toBe("Reopen ticket");
    expect(buttonLabel("start", ticket("ASSIGNED"))).toBe("Start work");
    expect(buttonLabel("edit", ticket("RESOLVED"))).toBe("Edit resolution");
  });
  it("the ⋮ menu keeps its short labels", () => {
    expect(actionLabel("edit", ticket("OPEN"))).toBe("Edit");
    expect(actionLabel("resolve", ticket("IN_PROGRESS"))).toBe("Resolve");
  });
});
