import { JSX, useEffect, useMemo } from "react";
import type { IHistoryRecord } from "../../types";
import { DayTotals_today } from "../dayTotals";
import { Nutrients_formatWithUnit } from "../nutrients";
import { Session_store } from "../session";
import { Target_isSet, Target_progress, Target_remaining } from "../targets";
import { WorkoutDays_from } from "../workoutDays";
import { useStoreData } from "./context";
import { useToday } from "./useToday";

export default function HomeCard(props: { history: IHistoryRecord[]; onOpen: () => void }): JSX.Element | null {
  const store = Session_store();
  const data = useStoreData(store);
  const workoutDays = useMemo(() => WorkoutDays_from(props.history), [props.history]);
  useToday();
  useEffect(() => {
    store.open().catch(() => undefined);
  }, [store]);
  if (data == null) {
    return null;
  }
  const { total, targets } = DayTotals_today(data, workoutDays, Date.now());
  const value = total.nutrients.protein ?? 0;
  const set = Target_isSet(targets.protein);
  return (
    <button
      type="button"
      data-testid="nutrition-home-card"
      onClick={props.onOpen}
      className="mx-4 my-2 flex min-h-14 items-center gap-3 rounded-2xl bg-background-subtlecardpurple px-4 py-2 text-left text-text-primary"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{Nutrients_formatWithUnit(total, "protein")} protein today</span>
        <span className="block text-xs text-text-secondary">
          {Nutrients_formatWithUnit(total, "calories")}
          {set ? ` · ${Target_remaining(value, targets.protein, "protein")}` : ""}
        </span>
      </span>
      {set && (
        <span className="h-1.5 w-20 overflow-hidden rounded-full bg-background-neutral" aria-hidden="true">
          <span
            className="block h-full rounded-full bg-button-primarybackground"
            style={{ width: `${Target_progress(value, targets.protein) * 100}%` }}
          />
        </span>
      )}
    </button>
  );
}
