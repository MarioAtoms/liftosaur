import { Diary_day, Diary_sum } from "./diary";
import { LocalDay_add, LocalDay_range } from "./localDay";
import { Nutrients_known } from "./nutrients";
import { Target_dayType, Target_forType, Target_status } from "./targets";
import { IDayTypeId, INutrientKey, INutrients, INutritionData, INutritionTotal, NUTRIENT_KEYS } from "./types";

export interface IDayReport {
  date: string;
  logged: boolean;
  excluded: boolean;
  worked: boolean;
  dayType: IDayTypeId;
  total: INutritionTotal;
  protein: ReturnType<typeof Target_status>;
  calories: ReturnType<typeof Target_status>;
}

export interface INutritionReport {
  days: IDayReport[];
  loggedDays: number;
  countedDays: number;
  averages: INutrients;
  incomplete: INutrientKey[];
  proteinDays: number;
  calorieDays: number;
  workoutDays: number;
  trainingAverages: INutritionTotal;
  otherAverages: INutritionTotal;
}

function average(days: IDayReport[]): INutrients {
  const result: INutrients = {};
  for (const key of NUTRIENT_KEYS) {
    const values = days.map((day) => day.total.nutrients[key]).filter(Nutrients_known);
    if (values.length > 0) {
      result[key] = values.reduce((sum, value) => sum + value, 0) / values.length;
    }
  }
  return result;
}

function incompleteIn(days: IDayReport[]): INutrientKey[] {
  return NUTRIENT_KEYS.filter((key) => days.some((day) => day.total.unknown.includes(key)));
}

function averageTotal(days: IDayReport[]): INutritionTotal {
  return { nutrients: average(days), unknown: incompleteIn(days) };
}

export function Report_build(data: INutritionData, from: string, to: string, workouts: Set<string>): INutritionReport {
  const days = LocalDay_range(from, to).map((date): IDayReport => {
    const entries = Diary_day(data.logs, date);
    const total = Diary_sum(entries);
    const dayType = Target_dayType(data, date, workouts);
    const targets = Target_forType(data.settings, dayType);
    const logged = entries.length > 0;
    return {
      date,
      logged,
      excluded: data.days[date]?.excluded ?? false,
      worked: workouts.has(date),
      dayType,
      total,
      protein: logged ? Target_status(total.nutrients.protein, targets.protein) : "none",
      calories: logged ? Target_status(total.nutrients.calories, targets.calories) : "none",
    };
  });
  const counted = days.filter((day) => day.logged && !day.excluded);
  return {
    days,
    loggedDays: days.filter((day) => day.logged).length,
    countedDays: counted.length,
    averages: average(counted),
    incomplete: incompleteIn(counted),
    proteinDays: counted.filter((day) => day.protein === "in").length,
    calorieDays: counted.filter((day) => day.calories === "in").length,
    workoutDays: days.filter((day) => day.worked).length,
    trainingAverages: averageTotal(counted.filter((day) => day.worked)),
    otherAverages: averageTotal(counted.filter((day) => !day.worked)),
  };
}

export function Report_trend(
  data: INutritionData,
  to: string,
  weeks: number,
  workouts: Set<string>
): INutritionReport[] {
  const reports: INutritionReport[] = [];
  for (let index = weeks - 1; index >= 0; index--) {
    const end = LocalDay_add(to, -7 * index);
    reports.push(Report_build(data, LocalDay_add(end, -6), end, workouts));
  }
  return reports;
}
