/** The gain of a property or the portfolio (value change): direction, text without a minus sign, and what a screen reader says. */
import { formatCurrency, formatPercent, toCents } from "@/lib/format";

export interface GainInfo {
  direction: "up" | "down" | "flat";
  /** "$14,500.00 (3.5%)", "$14,500.00" without a percent, or "No change". Never a minus sign. */
  text: string;
  /** "Up $14,500.00 (3.5%)", "Down ..." or "No change". */
  spoken: string;
}

const unsigned = (value: string) => value.replace(/^-/, "");

/** null when the change is unknown (no gain is shown). `percent` is null when the purchase price is $0. */
export function gainInfo(change: string | null, percent: string | null): GainInfo | null {
  if (change === null || change === "") return null;
  const cents = toCents(change);
  if (cents === 0) return { direction: "flat", text: "No change", spoken: "No change" };
  const text = formatCurrency(unsigned(change)) + (percent ? ` (${formatPercent(unsigned(percent))})` : "");
  return cents > 0 ? { direction: "up", text, spoken: `Up ${text}` } : { direction: "down", text, spoken: `Down ${text}` };
}
