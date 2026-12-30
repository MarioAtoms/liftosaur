import { Diary_build, Diary_riceWarning, ILogRequest } from "./diary";
import { LocalDay_of } from "./localDay";
import { Meal_needsWeight } from "./foods";
import { ILogEntry, INutritionData, INutritionWrite, IPortion } from "./types";

export type ILogPlan =
  | { type: "write"; entry: ILogEntry; writes: INutritionWrite[] }
  | { type: "needs-portion" }
  | { type: "not-found" }
  | { type: "rice"; entry: ILogEntry; other: ILogEntry };

export function Log_plan(
  data: INutritionData,
  request: ILogRequest,
  options: { id: string; now: number; riceOk?: boolean; savePortionAs?: string; makeUsual?: boolean }
): ILogPlan {
  const built = Diary_build(data, request, options.id, options.now);
  if (built.type !== "entry") {
    return built;
  }
  const { entry } = built;
  const other = options.riceOk
    ? undefined
    : Diary_riceWarning(data, { kind: request.kind, id: request.id, date: entry.date, sectionId: entry.sectionId });
  if (other != null) {
    return { type: "rice", entry, other };
  }
  const writes: INutritionWrite[] = [{ store: "logs", key: entry.id, value: entry }];
  if (request.portion != null && !entry.adjusted) {
    writes.push(...Log_rememberPortion(data, request.kind, entry.refId!, request.portion, options));
  }
  return { type: "write", entry, writes };
}

export function Log_rememberPortion(
  data: INutritionData,
  kind: ILogRequest["kind"],
  id: string,
  portion: IPortion,
  options: { savePortionAs?: string; makeUsual?: boolean } = {}
): INutritionWrite[] {
  if (kind === "recipe" && data.recipes[id] != null) {
    return [{ store: "recipes", key: id, value: { ...data.recipes[id], lastPortion: portion }, keepStamp: true }];
  }
  const meal = kind === "meal" ? data.meals[id] : undefined;
  if (meal == null) {
    return [];
  }
  const value = { ...meal, lastPortion: portion };
  if (Meal_needsWeight(meal) && portion.grams != null) {
    value.defaultPortion = options.makeUsual ? portion : (meal.defaultPortion ?? portion);
    const name = options.savePortionAs;
    if (name != null) {
      const others = (meal.portions ?? []).filter((saved) => saved.name !== name);
      value.portions = [...others, { name, grams: portion.grams }];
    }
  }
  return [{ store: "meals", key: id, value, keepStamp: true }];
}

export function Log_time(date: string, now: number): number {
  return date === LocalDay_of(now) ? now : new Date(`${date}T12:00:00`).getTime();
}
