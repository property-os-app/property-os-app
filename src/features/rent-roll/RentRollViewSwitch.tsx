import { useSearchParams } from "react-router";
import { PeriodUnitSwitch } from "@/features/shared/PeriodPicker";
import { viewSwitchParams, type RentRollView } from "@/features/rent-roll/yearStats";

/**
 * Month | Year switch in the Rent Roll header. `period` is the current view's month ("YYYY-MM") or year ("YYYY"):
 * the other view opens on the matching period (see viewSwitchParams). Keeps the search and the scroll position.
 */
export function RentRollViewSwitch({ view, period }: { view: RentRollView; period: string }) {
  const [, setParams] = useSearchParams();
  return (
    <PeriodUnitSwitch
      label="Rent roll view"
      value={view}
      onChange={(next) => setParams((prev) => viewSwitchParams(prev, next, period), { preventScrollReset: true })}
    />
  );
}
