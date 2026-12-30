import { JSX, useMemo } from "react";
import { NutritionScreen } from "../../nutrition/entry";
import { WorkoutDays_from } from "../../nutrition/workoutDays";
import { NutritionNavigation_close } from "../nutritionNavigation";
import { useAppState } from "../StateContext";

export function NavScreenNutrition(): JSX.Element {
  const { state } = useAppState();
  const { history, settings } = state.storage;
  const startsMonday = settings.startWeekFromMonday ?? false;
  const host = useMemo(
    () => ({ workoutDays: WorkoutDays_from(history), startsMonday, close: NutritionNavigation_close }),
    [history, startsMonday]
  );
  return <NutritionScreen host={host} />;
}
