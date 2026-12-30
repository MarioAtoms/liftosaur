import { LocalDay_isValid } from "./localDay";
import { Nutrients_known } from "./nutrients";
import { Report_build } from "./reports";
import { Seed_meta } from "./seed";
import { INutritionData, INutritionSettings, INutritionWrite, IRecipe, NUTRIENT_KEYS } from "./types";

export const BACKUP_FORMAT = "strength-and-honor-nutrition";
export const RECIPE_FORMAT = "strength-and-honor-recipe";
export const SUMMARY_FORMAT = "strength-and-honor-nutrition-summary";
export const BACKUP_VERSION = 1;

const TABLES = ["recipes", "foods", "meals", "logs", "days", "tags", "grocery", "plan"] as const;
export type IBackupTable = (typeof TABLES)[number];

export interface INutritionBackup {
  format: typeof BACKUP_FORMAT;
  schemaVersion: number;
  exportedAt: string;
  data: Partial<Omit<INutritionData, "settings">> & { settings?: Partial<INutritionSettings> };
}

export function Backup_export(data: INutritionData, now: number): INutritionBackup {
  return {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_VERSION,
    exportedAt: new Date(now).toISOString(),
    data: { ...data },
  };
}

export function Backup_exportRecipe(data: INutritionData, recipe: IRecipe): object {
  const ids = new Set(recipe.ingredients.flatMap((ingredient) => ingredient.parts.map((part) => part.foodId)));
  const foods = Object.fromEntries([...ids].filter((id) => data.foods[id] != null).map((id) => [id, data.foods[id]]));
  const { favorite: _favorite, lastPortion: _lastPortion, ...shared } = recipe;
  return { format: RECIPE_FORMAT, schemaVersion: BACKUP_VERSION, recipe: shared, foods };
}

type IRow = Record<string, unknown>;

function isRow(value: unknown): value is IRow {
  return typeof value === "object" && value != null && !Array.isArray(value);
}

function isNutrients(value: unknown): boolean {
  return isRow(value) && NUTRIENT_KEYS.every((key) => value[key] == null || Nutrients_known(value[key]));
}

const isText = (value: unknown): boolean => typeof value === "string";
const isPositive = (value: unknown): boolean => Nutrients_known(value) && (value as number) > 0;

function isIngredient(value: unknown): boolean {
  return (
    isRow(value) &&
    isText(value.name) &&
    isText(value.text) &&
    (value.amount == null || Nutrients_known(value.amount)) &&
    Array.isArray(value.parts) &&
    value.parts.every((part) => isRow(part) && isText(part.foodId) && Nutrients_known(part.grams)) &&
    (value.nutrients == null || isNutrients(value.nutrients))
  );
}

function isMealItem(value: unknown): boolean {
  if (!isRow(value)) {
    return false;
  }
  return value.kind === "custom"
    ? isText(value.name) && isNutrients(value.nutrients)
    : (value.kind === "food" || value.kind === "recipe") && isText(value.id);
}

function isTextList(value: unknown): boolean {
  return Array.isArray(value) && value.every(isText);
}

const CHECKS: Record<IBackupTable, (row: IRow) => boolean> = {
  recipes: (row) =>
    isText(row.name) &&
    isPositive(row.servings) &&
    Array.isArray(row.ingredients) &&
    row.ingredients.every(isIngredient) &&
    isTextList(row.steps) &&
    isTextList(row.tags) &&
    isTextList(row.mealTypes) &&
    (row.override == null || isNutrients(row.override)),
  foods: (row) => isText(row.name) && isNutrients(row.nutrients),
  meals: (row) => isText(row.name) && Array.isArray(row.items) && row.items.every(isMealItem),
  logs: (row) =>
    isText(row.name) &&
    isText(row.date) &&
    LocalDay_isValid(row.date as string) &&
    isText(row.at) &&
    isText(row.sectionId) &&
    isNutrients(row.nutrients) &&
    isRow(row.portion) &&
    Array.isArray(row.unknown),
  days: (row) => isText(row.date) && LocalDay_isValid(row.date as string),
  tags: (row) => isText(row.name) && typeof row.enabled === "boolean",
  grocery: (row) => Array.isArray(row.items),
  plan: (row) => isText(row.date) && isText(row.recipeId) && isPositive(row.servings),
};

export type IBackupRead = { success: true; backup: INutritionBackup } | { success: false; errors: string[] };

export function Backup_read(text: string): IBackupRead {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { success: false, errors: ["This file isn't valid JSON."] };
  }
  return Backup_validate(json);
}

export function Backup_validate(json: unknown): IBackupRead {
  if (!isRow(json)) {
    return { success: false, errors: ["This file isn't a nutrition backup."] };
  }
  if (isRow(json.nutrition)) {
    return Backup_validate(json.nutrition);
  }
  if (json.format === RECIPE_FORMAT && isRow(json.recipe) && isText(json.recipe.id)) {
    const foods = isRow(json.foods) ? json.foods : {};
    const data = { recipes: { [json.recipe.id as string]: json.recipe }, foods };
    return Backup_validate({ format: BACKUP_FORMAT, schemaVersion: json.schemaVersion, exportedAt: "", data });
  }
  if (json.format !== BACKUP_FORMAT || !isRow(json.data)) {
    return { success: false, errors: ["This file isn't a nutrition backup or a recipe from this app."] };
  }
  if (typeof json.schemaVersion !== "number" || json.schemaVersion > BACKUP_VERSION) {
    return { success: false, errors: ["This backup comes from a newer version of the app. Update the app first."] };
  }
  const errors = TABLES.flatMap((table) => tableErrors(table, (json.data as IRow)[table]));
  if (errors.length > 0) {
    return { success: false, errors: errors.slice(0, 8) };
  }
  return { success: true, backup: json as unknown as INutritionBackup };
}

function tableErrors(table: IBackupTable, value: unknown): string[] {
  if (value == null) {
    return [];
  }
  if (!isRow(value)) {
    return [`"${table}" isn't a list the app can read.`];
  }
  return Object.entries(value)
    .filter(([key, row]) => key === "__proto__" || !isRow(row) || !CHECKS[table](row))
    .map(([key]) => `"${table}" has an entry the app can't read: ${key.slice(0, 60)}`);
}

export interface IImportPlan {
  writes: INutritionWrite[];
  counts: Record<IBackupTable, { added: number; updated: number; same: number; removed: number }>;
}

function emptyCounts(): IImportPlan["counts"] {
  return Object.fromEntries(
    TABLES.map((table) => [table, { added: 0, updated: 0, same: 0, removed: 0 }])
  ) as IImportPlan["counts"];
}

function stamp(row: unknown): number {
  const { updatedAt, deletedAt } = row as { updatedAt?: number; deletedAt?: number };
  return Math.max(updatedAt ?? 0, deletedAt ?? 0);
}

export function Backup_planMerge(current: INutritionData, backup: INutritionBackup): IImportPlan {
  const plan: IImportPlan = { writes: [], counts: emptyCounts() };
  for (const table of TABLES) {
    const mine = current[table] as Record<string, unknown>;
    for (const [key, value] of Object.entries(backup.data[table] ?? {})) {
      const existing = mine[key];
      if (existing != null && stamp(value) <= stamp(existing)) {
        plan.counts[table].same += 1;
        continue;
      }
      plan.counts[table][existing == null ? "added" : "updated"] += 1;
      plan.writes.push({ store: table, key, value });
    }
  }
  if (!current.settings.setupDone && backup.data.settings != null) {
    plan.writes.push({ store: "settings", key: "settings", value: backup.data.settings });
  }
  plan.writes.push({ store: "meta", key: "meta", value: mergedMeta(current, backup) });
  return plan;
}

function mergedMeta(current: INutritionData, backup: INutritionBackup): INutritionData["meta"] {
  const theirs = Seed_meta(backup.data.meta);
  const join = (a: string[], b: string[]): string[] => [...new Set([...a, ...b])];
  return {
    seededRecipes: join(current.meta.seededRecipes, theirs.seededRecipes),
    seededFoods: join(current.meta.seededFoods, theirs.seededFoods),
    seededMeals: join(current.meta.seededMeals, theirs.seededMeals),
  };
}

export function Backup_planReplace(current: INutritionData, backup: INutritionBackup): IImportPlan {
  const plan: IImportPlan = { writes: [], counts: emptyCounts() };
  for (const table of TABLES) {
    const theirs = (backup.data[table] ?? {}) as Record<string, unknown>;
    for (const key of Object.keys(current[table])) {
      if (theirs[key] == null) {
        plan.counts[table].removed += 1;
        plan.writes.push({ store: table, key, value: undefined });
      }
    }
    for (const [key, value] of Object.entries(theirs)) {
      plan.counts[table][(current[table] as Record<string, unknown>)[key] == null ? "added" : "updated"] += 1;
      plan.writes.push({ store: table, key, value });
    }
  }
  if (backup.data.settings != null) {
    plan.writes.push({ store: "settings", key: "settings", value: backup.data.settings });
  }
  plan.writes.push({ store: "meta", key: "meta", value: Seed_meta(backup.data.meta) });
  return plan;
}

export function Backup_summary(
  data: INutritionData,
  from: string,
  to: string,
  workouts: Set<string>,
  now: number
): object {
  const report = Report_build(data, from, to, workouts);
  return {
    format: SUMMARY_FORMAT,
    schemaVersion: BACKUP_VERSION,
    exportedAt: new Date(now).toISOString(),
    days: report.days
      .filter((day) => day.logged && !day.excluded)
      .map((day) => ({
        date: day.date,
        ...Object.fromEntries(NUTRIENT_KEYS.map((key) => [key, roundOrNull(day.total.nutrients[key])])),
        incomplete: day.total.unknown,
        workout: day.worked,
      })),
  };
}

function roundOrNull(value: number | undefined): number | null {
  return value == null ? null : Math.round(value * 10) / 10;
}
