/**
 * The note under an "average per month" figure from the API (expense summary `averageMonths`, ticket summary
 * `cost.averageMonths`): "over 12 months", "over 3 months so far" while the period includes today, "No months yet" when no
 * month has started (0 or null). Pass today in UTC (`todayUTC()`): the API counts the months up to today in UTC, and its
 * default "to" is that day. Pure, unit-tested.
 */
import { plural } from "@/lib/labels";

export function averageNote(months: number | null | undefined, range: { from: string; to: string }, today: string): string {
  if (!months) return "No months yet";
  const soFar = range.from <= today && today <= range.to;
  return `over ${plural(months, "month")}${soFar ? " so far" : ""}`;
}
