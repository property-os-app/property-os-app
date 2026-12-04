import { describe, expect, it, vi } from "vitest";
import { measureScrollbarWidth, setScrollbarWidthVar } from "@/lib/scrollbarWidth";

/** A fake document whose probe reports the given widths. */
function fakeDoc(offsetWidth: number, clientWidth: number) {
  const probe = { style: { cssText: "" }, offsetWidth, clientWidth, remove: vi.fn() };
  const setProperty = vi.fn();
  const doc = {
    createElement: vi.fn(() => probe),
    body: { appendChild: vi.fn() },
    documentElement: { style: { setProperty } },
  } as unknown as Document;
  return { doc, probe, setProperty };
}

describe("scrollbar width", () => {
  it("measures a classic scrollbar and removes the probe", () => {
    const { doc, probe } = fakeDoc(100, 85);
    expect(measureScrollbarWidth(doc)).toBe(15);
    expect(probe.remove).toHaveBeenCalled();
  });

  it("is 0 with overlay scrollbars", () => {
    expect(measureScrollbarWidth(fakeDoc(100, 100).doc)).toBe(0);
  });

  it("sets --scrollbar-width on <html>", () => {
    const { doc, setProperty } = fakeDoc(100, 83);
    setScrollbarWidthVar(doc);
    expect(setProperty).toHaveBeenCalledWith("--scrollbar-width", "17px");
  });
});
