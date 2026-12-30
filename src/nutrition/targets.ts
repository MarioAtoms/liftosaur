import { LocalDay_weekday } from "./localDay";
import { Nutrients_known, Nutrients_unit } from "./nutrients";
import { IDayTypeId, INutrientKey, INutritionData, INutritionSettings, IRange, ITargets, NUTRIENT_KEYS } from "./types";

export const DAY_TYPE_LABELS: Record<IDayTypeId, string> = {
  default: "Every day",
  training: "Training day",
  walking: "Walking day",
  rest: "Rest day",
};

export function Target_dayType(data: INutritionData, date: string, workoutDays: Set<string>): IDayTypeId {
  const chosen = data.days[date]?.dayType;
  if (chosen != null) {
    return chosen;
  }
  if (data.settings.workoutMakesTrainingDay && workoutDays.has(date)) {
    return "training";
  }
  return data.settings.schedule[LocalDay_weekday(date)] ?? "default";
}

export function Target_isSet(range: IRange | undefined): range is IRange {
  return range != null && (Nutrients_known(range.min) || Nutrients_known(range.max));
}

export function Target_forType(settings: INutritionSettings, type: IDayTypeId): ITargets {
  const result: ITargets = {};
  for (const key of NUTRIENT_KEYS) {
    const own = settings.targets[type]?.[key];
    const range = Target_isSet(own) ? own : settings.targets.default[key];
    if (Target_isSet(range)) {
      result[key] = range;
    }
  }
  return result;
}

export function Target_goal(range: IRange | undefined): number | undefined {
  return range?.min ?? range?.max;
}

export function Target_text(range: IRange | undefined, key: INutrientKey): string {
  if (!Target_isSet(range)) {
    return "";
  }
  const unit = Nutrients_unit(key);
  if (range.min != null && range.max != null) {
    return range.min === range.max ? `${range.min} ${unit}` : `${range.min}–${range.max} ${unit}`;
  }
  return range.min != null ? `at least ${range.min} ${unit}` : `up to ${range.max} ${unit}`;
}

export function Target_remaining(value: number, range: IRange | undefined, key: INutrientKey): string {
  if (!Target_isSet(range)) {
    return "";
  }
  const unit = Nutrients_unit(key);
  const toMin = range.min != null ? Math.round(range.min - value) : undefined;
  const toMax = range.max != null ? Math.round(range.max - value) : undefined;
  if (toMin != null && toMin > 0) {
    return `${toMin} ${unit} to go`;
  }
  if (toMax != null && toMax < 0) {
    return `${-toMax} ${unit} over`;
  }
  return toMin != null ? "in range" : `${toMax} ${unit} left`;
}

export function Target_status(value: number | undefined, range: IRange | undefined): "none" | "under" | "in" | "over" {
  if (!Target_isSet(range) || value == null) {
    return "none";
  }
  if (range.min != null && Math.round(value) < range.min) {
    return "under";
  }
  return range.max != null && Math.round(value) > range.max ? "over" : "in";
}

export function Target_progress(value: number, range: IRange | undefined): number {
  const goal = Target_goal(range);
  return goal == null || goal <= 0 ? 0 : Math.min(1, Math.max(0, value / goal));
}

export function Target_parse(minText: string, maxText: string): IRange | undefined {
  const read = (text: string): number | undefined => {
    const value = Number(text.trim().replace(",", "."));
    return text.trim() !== "" && Nutrients_known(value) ? value : undefined;
  };
  const min = read(minText);
  const max = read(maxText);
  if (min == null && max == null) {
    return undefined;
  }
  if (min != null && max != null && min > max) {
    return { min: max, max: min };
  }
  return { ...(min != null ? { min } : {}), ...(max != null ? { max } : {}) };
}

const KCAL_PER_FAT_GRAM = 9;
const KCAL_PER_CARB_OR_PROTEIN_GRAM = 4;
const FAT_SHARE_OF_CALORIES = 0.28;

export function Target_startingCarbsAndFat(targets: ITargets): ITargets | undefined {
  const calories = midpoint(targets.calories);
  const protein = midpoint(targets.protein);
  if (calories == null || protein == null) {
    return undefined;
  }
  const fat = Math.round((calories * FAT_SHARE_OF_CALORIES) / KCAL_PER_FAT_GRAM);
  const carbs = Math.round(
    (calories - protein * KCAL_PER_CARB_OR_PROTEIN_GRAM - fat * KCAL_PER_FAT_GRAM) / KCAL_PER_CARB_OR_PROTEIN_GRAM
  );
  return carbs <= 0 ? undefined : { carbs: { min: carbs }, fat: { min: fat } };
}

function midpoint(range: IRange | undefined): number | undefined {
  if (!Target_isSet(range)) {
    return undefined;
  }
  return range.min != null && range.max != null ? (range.min + range.max) / 2 : (range.min ?? range.max);
}
