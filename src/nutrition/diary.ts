import {
  Food_canMeasure,
  Food_defaultPortion,
  Food_forPortion,
  Food_isRice,
  Meal_containsRice,
  Meal_forPortion,
  Meal_needsWeight,
  MealItem_total,
  Meal_quickPortion,
  Recipe_containsRice,
} from "./foods";
import { LocalDay_add, LocalDay_minuteOfDay, LocalDay_of } from "./localDay";
import { Nutrients_clean, Nutrients_missing, Nutrients_scale, Nutrients_sum } from "./nutrients";
import {
  Recipe_canMeasure,
  Recipe_isSame,
  Recipe_displayName,
  Recipe_forLogging,
  Recipe_forPortion,
  Recipe_portionServings,
} from "./recipes";
import {
  IFood,
  ILogEntry,
  IMealItem,
  IMealSection,
  INutrients,
  INutritionData,
  INutritionTotal,
  IPortion,
  IRecipe,
  ISavedMeal,
  ITargetKind,
  NUTRIENT_KEYS,
} from "./types";

export interface ILogRequest {
  kind: ITargetKind;
  id: string;
  portion?: IPortion;
  sectionId?: string;
  date?: string;
  recipe?: IRecipe;
  via: ILogEntry["via"];
}

export type ILogBuild = { type: "entry"; entry: ILogEntry } | { type: "needs-portion" } | { type: "not-found" };

export function Diary_visibleSections(sections: IMealSection[]): IMealSection[] {
  return sections.filter((section) => !section.hidden);
}

export function Diary_sectionAt(sections: IMealSection[], time: number): string {
  const visible = Diary_visibleSections(sections);
  const candidates = visible.length > 0 ? visible : sections;
  if (candidates.length === 0) {
    return "other";
  }
  const minute = LocalDay_minuteOfDay(time);
  const byTime = [...candidates].sort((a, b) => a.startMinute - b.startMinute);
  const started = byTime.filter((section) => section.startMinute <= minute);
  return (started[started.length - 1] ?? byTime[byTime.length - 1]).id;
}

export function Diary_resolveSection(sections: IMealSection[], sectionId: string | undefined, time: number): string {
  return sections.some((section) => section.id === sectionId && !section.hidden)
    ? (sectionId as string)
    : Diary_sectionAt(sections, time);
}

export function Diary_lastPortion(data: INutritionData, kind: ITargetKind, id: string): IPortion {
  if (kind === "food") {
    const last = Diary_recent(data).find((entry) => entry.kind === "food" && entry.refId === id);
    return data.foods[id] != null ? Food_usualPortion(data.foods[id], last) : { servings: 1 };
  }
  if (kind === "recipe") {
    const recipe = data.recipes[id] != null ? Recipe_forLogging(data.recipes[id], data.recipes) : undefined;
    return recipe != null ? Recipe_usualPortion(recipe) : { servings: 1 };
  }
  const meal = data.meals[id];
  return meal?.lastPortion ?? meal?.defaultPortion ?? (meal != null && Meal_needsWeight(meal) ? {} : { servings: 1 });
}

export function Food_usualPortion(food: IFood, last: ILogEntry | undefined): IPortion {
  return last != null && Food_canMeasure(food, last.portion) ? last.portion : Food_defaultPortion(food);
}

export function Recipe_usualPortion(recipe: IRecipe): IPortion {
  const { lastPortion } = recipe;
  return lastPortion != null && Recipe_canMeasure(recipe, lastPortion) ? lastPortion : { servings: 1 };
}

export function Diary_total(
  data: INutritionData,
  kind: ITargetKind,
  id: string,
  portion: IPortion,
  recipe?: IRecipe
): INutritionTotal {
  if (kind === "food") {
    return Food_forPortion(data.foods[id], portion);
  }
  return kind === "recipe"
    ? Recipe_forPortion(recipe ?? Recipe_forLogging(data.recipes[id], data.recipes), portion, data.foods)
    : Meal_forPortion(data.meals[id], portion, data);
}

export function Diary_build(data: INutritionData, request: ILogRequest, id: string, now: number): ILogBuild {
  const target = resolveTarget(data, request);
  if (target == null) {
    return { type: "not-found" };
  }
  if (target.portion == null) {
    return { type: "needs-portion" };
  }
  const entry: ILogEntry = {
    id,
    date: request.date ?? LocalDay_of(now),
    at: new Date(now).toISOString(),
    sectionId: Diary_resolveSection(data.settings.sections, request.sectionId ?? target.sectionId, now),
    kind: request.kind,
    refId: target.id,
    name: target.name,
    portion: target.portion,
    nutrients: Nutrients_clean(target.total.nutrients),
    unknown: target.total.unknown,
    estimated: target.estimated,
    via: request.via,
  };
  if (target.rice) {
    entry.containsRice = true;
  }
  if (request.recipe != null && !Recipe_isSame(request.recipe, data.recipes[request.id])) {
    entry.adjusted = true;
  }
  return { type: "entry", entry };
}

interface IResolvedTarget {
  id: string;
  name: string;
  sectionId?: string;
  portion?: IPortion;
  total: INutritionTotal;
  rice: boolean;
  estimated: boolean;
}

const NOTHING: INutritionTotal = { nutrients: {}, unknown: [] };

function resolveTarget(data: INutritionData, request: ILogRequest): IResolvedTarget | undefined {
  if (request.kind === "food") {
    const food = data.foods[request.id];
    if (food == null || food.deletedAt != null) {
      return undefined;
    }
    const portion = request.portion ?? Diary_lastPortion(data, "food", food.id);
    return {
      id: food.id,
      name: food.name,
      portion: Food_canMeasure(food, portion) ? portion : undefined,
      total: Food_forPortion(food, portion),
      rice: Food_isRice(food.id, food),
      estimated: food.origin !== "custom" && food.origin !== "off",
    };
  }
  if (request.kind === "recipe") {
    const base = data.recipes[request.id];
    const recipe = request.recipe ?? (base != null ? Recipe_forLogging(base, data.recipes) : undefined);
    if (recipe == null || (request.recipe == null && base.deletedAt != null)) {
      return undefined;
    }
    const portion = request.portion ?? Recipe_usualPortion(recipe);
    return {
      id: request.recipe != null ? request.id : recipe.id,
      name: Recipe_displayName(recipe),
      portion: Recipe_canMeasure(recipe, portion) ? portion : undefined,
      total: Recipe_forPortion(recipe, portion, data.foods),
      rice: Recipe_containsRice(recipe, data),
      estimated: recipe.override == null,
    };
  }
  const meal = data.meals[request.id];
  if (meal == null || meal.deletedAt != null) {
    return undefined;
  }
  const fits = request.portion == null || Meal_needsWeight(meal) === (request.portion.grams != null);
  const portion = fits ? (request.portion ?? Meal_quickPortion(meal)) : undefined;
  return {
    id: meal.id,
    name: meal.name,
    sectionId: meal.sectionId,
    portion,
    total: portion == null ? NOTHING : Meal_forPortion(meal, portion, data),
    rice: Meal_containsRice(meal, data),
    estimated: true,
  };
}

export function Diary_quickAdd(
  args: { name: string; nutrients: INutrients; sectionId: string; date: string },
  id: string,
  now: number
): ILogEntry {
  const nutrients = Nutrients_clean(args.nutrients);
  return {
    id,
    date: args.date,
    at: new Date(now).toISOString(),
    sectionId: args.sectionId,
    kind: "quick",
    name: args.name.trim() === "" ? "Quick add" : args.name.trim(),
    portion: { servings: 1 },
    nutrients,
    unknown: Nutrients_missing(nutrients),
    estimated: false,
    via: "tap",
  };
}

export function Diary_changePortion(entry: ILogEntry, portion: IPortion, data: INutritionData): ILogEntry {
  const meal = entry.kind === "meal" && entry.refId != null ? data.meals[entry.refId] : undefined;
  if (meal != null && Meal_needsWeight(meal) && entry.portion.grams != null && portion.grams != null) {
    return { ...entry, portion, nutrients: reweighed(entry, meal, portion, data) };
  }
  const factor = portionFactor(entry, portion, data);
  if (factor == null) {
    return entry;
  }
  return { ...entry, portion, nutrients: Nutrients_scale(entry.nutrients, factor) };
}

// A weighed usual can also hold foods with a fixed amount, and those stay as they were logged.
function reweighed(entry: ILogEntry, meal: ISavedMeal, portion: IPortion, data: INutritionData): INutrients {
  const fixed = Meal_forPortion(meal, { grams: 0 }, data).nutrients;
  const factor = portion.grams! / entry.portion.grams!;
  const nutrients = { ...entry.nutrients };
  for (const key of NUTRIENT_KEYS) {
    const logged = entry.nutrients[key];
    if (logged != null) {
      const same = Math.min(fixed[key] ?? 0, logged);
      nutrients[key] = same + (logged - same) * factor;
    }
  }
  return nutrients;
}

function portionFactor(entry: ILogEntry, portion: IPortion, data: INutritionData): number | undefined {
  const { grams, cooked } = entry.portion;
  if (grams != null && portion.grams != null && grams > 0 && Boolean(cooked) === Boolean(portion.cooked)) {
    return portion.grams / grams;
  }
  if (entry.portion.servings != null && portion.servings != null && entry.portion.servings > 0) {
    return portion.servings / entry.portion.servings;
  }
  const recipe = entry.kind === "recipe" && entry.refId != null ? data.recipes[entry.refId] : undefined;
  if (recipe == null) {
    return undefined;
  }
  const before = Recipe_portionServings(recipe, entry.portion);
  return before > 0 ? Recipe_portionServings(recipe, portion) / before : undefined;
}

export function Diary_refreshed(entry: ILogEntry, data: INutritionData): ILogEntry | undefined {
  if (entry.kind === "quick" || entry.refId == null || entry.adjusted) {
    return undefined;
  }
  const recipe = entry.kind === "recipe" ? data.recipes[entry.refId] : undefined;
  const built = Diary_build(
    data,
    { kind: entry.kind, id: entry.refId, portion: entry.portion, via: entry.via, recipe },
    entry.id,
    Date.parse(entry.at)
  );
  if (built.type !== "entry") {
    return undefined;
  }
  return { ...built.entry, date: entry.date, at: entry.at, sectionId: entry.sectionId };
}

export function Diary_entriesFor(data: INutritionData, kind: ITargetKind, id: string): ILogEntry[] {
  return Object.values(data.logs).filter((entry) => entry.kind === kind && entry.refId === id);
}

export function Diary_day(logs: Record<string, ILogEntry>, date: string): ILogEntry[] {
  return Object.values(logs)
    .filter((entry) => entry.date === date)
    .sort((a, b) => a.at.localeCompare(b.at) || a.id.localeCompare(b.id));
}

export function Diary_sum(entries: ILogEntry[]): INutritionTotal {
  return Nutrients_sum(entries);
}

export interface IDiarySection {
  section: IMealSection;
  entries: ILogEntry[];
  total: INutritionTotal;
}

export function Diary_bySection(sections: IMealSection[], entries: ILogEntry[]): IDiarySection[] {
  const known = new Set(sections.map((section) => section.id));
  const rows = sections
    .map((section) => ({ section, entries: entries.filter((entry) => entry.sectionId === section.id) }))
    .filter((row) => !row.section.hidden || row.entries.length > 0);
  const rest = entries.filter((entry) => !known.has(entry.sectionId));
  if (rest.length > 0) {
    rows.push({ section: { id: "other", name: "Other", startMinute: 0 }, entries: rest });
  }
  return rows.map((row) => ({ ...row, total: Diary_sum(row.entries) }));
}

export function Diary_copy(entries: ILogEntry[], date: string, newId: () => string, now: number): ILogEntry[] {
  return entries.map((entry, index) => ({
    ...entry,
    id: newId(),
    date,
    at: new Date(now + index).toISOString(),
    via: "copy",
  }));
}

export function Diary_yesterday(data: INutritionData, date: string): ILogEntry[] {
  return Diary_day(data.logs, LocalDay_add(date, -1));
}

export function Diary_recent(data: INutritionData, limit: number = 200): ILogEntry[] {
  const seen = new Set<string>();
  const recent: ILogEntry[] = [];
  const sorted = Object.values(data.logs).sort((a, b) => b.at.localeCompare(a.at));
  for (const entry of sorted) {
    const key = `${entry.kind}:${entry.refId ?? entry.name}`;
    if (!seen.has(key)) {
      seen.add(key);
      recent.push(entry);
    }
    if (recent.length >= limit) {
      break;
    }
  }
  return recent;
}

export function Diary_latest(data: INutritionData): ILogEntry | undefined {
  return Object.values(data.logs).reduce<ILogEntry | undefined>(
    (latest, entry) => (latest == null || entry.at > latest.at ? entry : latest),
    undefined
  );
}

export function Diary_riceWarning(
  data: INutritionData,
  request: { kind: ITargetKind; id: string; date: string; sectionId: string }
): ILogEntry | undefined {
  if (!data.settings.riceWarning) {
    return undefined;
  }
  const isPlainRice =
    request.kind === "food"
      ? Food_isRice(request.id, data.foods[request.id])
      : request.kind === "meal" && data.meals[request.id] != null && Meal_needsWeight(data.meals[request.id]);
  if (!isPlainRice || (request.kind === "meal" && !Meal_containsRice(data.meals[request.id], data))) {
    return undefined;
  }
  return Diary_day(data.logs, request.date).find(
    (entry) => entry.sectionId === request.sectionId && entry.kind === "recipe" && entry.containsRice === true
  );
}

export function Diary_toMealItems(entries: ILogEntry[], data: INutritionData): IMealItem[] {
  return entries.map((entry) => {
    const item = linkedItem(entry);
    if (item != null && sameNumbers(MealItem_total(item, data), entry)) {
      return item;
    }
    return { kind: "custom", name: entry.name, nutrients: entry.nutrients, unknown: entry.unknown };
  });
}

function linkedItem(entry: ILogEntry): IMealItem | undefined {
  if (entry.refId == null || entry.adjusted) {
    return undefined;
  }
  if (entry.kind === "food") {
    return { kind: "food", id: entry.refId, ...entry.portion };
  }
  return entry.kind === "recipe" && entry.portion.servings != null
    ? { kind: "recipe", id: entry.refId, servings: entry.portion.servings }
    : undefined;
}

function sameNumbers(a: INutritionTotal, b: INutritionTotal): boolean {
  return (["calories", "protein"] as const).every(
    (key) => Math.abs((a.nutrients[key] ?? -1) - (b.nutrients[key] ?? -1)) < 0.5
  );
}
