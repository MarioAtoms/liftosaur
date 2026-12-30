import { Diary_day, Diary_sum } from "./diary";
import { LocalDay_of } from "./localDay";
import { Target_dayType, Target_forType } from "./targets";
import { INutritionData, INutritionTotal, ITargets } from "./types";

export function DayTotals_today(
  data: INutritionData,
  workoutDays: Set<string>,
  now: number
): { total: INutritionTotal; targets: ITargets } {
  const date = LocalDay_of(now);
  return {
    total: Diary_sum(Diary_day(data.logs, date)),
    targets: Target_forType(data.settings, Target_dayType(data, date, workoutDays)),
  };
}
