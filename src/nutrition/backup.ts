import { DAY_TYPE_LABELS, Target_isSet } from "./targets";
import { LocalDay_isValid } from "./localDay";
import { Nutrients_known } from "./nutrients";
import { Recipe_isSame } from "./recipes";
import { Report_build } from "./reports";
import { Seed_meta } from "./seed";
import { Settings_defaults, Settings_merge } from "./settings";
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
  single?: boolean;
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
const isMissingOr =
  (check: (value: unknown) => boolean) =>
  (value: unknown): boolean =>
    value == null || check(value);

const isListOf =
  (check: (value: unknown) => boolean) =>
  (value: unknown): boolean =>
    Array.isArray(value) && value.every(check);

const isTextList = isListOf(isText);
const isUnknownList = isListOf((value) => NUTRIENT_KEYS.some((key) => key === value));
const TARGET_KINDS = ["food", "recipe", "meal"];

function isPortion(value: unknown): boolean {
  const isFlag = isMissingOr((flag) => typeof flag === "boolean");
  return (
    isRow(value) &&
    isMissingOr(isPositive)(value.servings) &&
    isMissingOr(isPositive)(value.grams) &&
    isFlag(value.cooked)
  );
}

function isServingWeight(value: unknown): boolean {
  return isRow(value) && isMissingOr(isPositive)(value.raw) && isMissingOr(isPositive)(value.cooked);
}

function isSavedPortion(value: unknown): boolean {
  return isRow(value) && (isText(value.name) || isText(value.label)) && isPositive(value.grams);
}

function isPhoto(value: unknown): boolean {
  return typeof value === "string" && /^data:image\/(jpeg|png|webp|gif);base64,/.test(value);
}

function isTagAction(value: unknown): boolean {
  if (!isRow(value)) {
    return false;
  }
  if (value.type === "log") {
    return TARGET_KINDS.includes(String(value.kind)) && isText(value.id) && isMissingOr(isPortion)(value.portion);
  }
  return value.type === "open" ? isText(value.screen) : value.type === "repeat-last" || value.type === "copy-yesterday";
}

function isGroceryItem(value: unknown): boolean {
  return (
    isRow(value) &&
    isText(value.key) &&
    isText(value.name) &&
    isText(value.department) &&
    isListOf((row) => isRow(row) && Nutrients_known(row.amount) && isText(row.unit))(value.quantities) &&
    isTextList(value.notes) &&
    isTextList(value.from)
  );
}

function isIngredient(value: unknown): boolean {
  return (
    isRow(value) &&
    isText(value.id) &&
    isText(value.name) &&
    isText(value.text) &&
    (value.amount == null || Nutrients_known(value.amount)) &&
    Array.isArray(value.parts) &&
    value.parts.every(
      (part) =>
        isRow(part) && isText(part.foodId) && Nutrients_known(part.grams) && isMissingOr(Nutrients_known)(part.servings)
    ) &&
    (value.nutrients == null || isNutrients(value.nutrients))
  );
}

function isMealItem(value: unknown): boolean {
  if (!isRow(value)) {
    return false;
  }
  return value.kind === "custom"
    ? isText(value.name) && isNutrients(value.nutrients) && isMissingOr(isUnknownList)(value.unknown)
    : (value.kind === "food" || value.kind === "recipe") && isText(value.id) && isPortion(value);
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
    isText(row.cuisine) &&
    isText(row.notes) &&
    isText(row.time) &&
    Nutrients_known(row.timeMinutes) &&
    isMissingOr(isRow)(row.source) &&
    isMissingOr(isPositive)(row.cookedGrams) &&
    isMissingOr(isPhoto)(row.photo) &&
    isMissingOr(isPortion)(row.lastPortion) &&
    isMissingOr(isNutrients)(row.override),
  foods: (row) =>
    isText(row.name) &&
    isNutrients(row.nutrients) &&
    isMissingOr(isPositive)(row.servingGrams) &&
    isMissingOr(isListOf(isSavedPortion))(row.portions),
  meals: (row) =>
    isText(row.name) &&
    isListOf(isMealItem)(row.items) &&
    isMissingOr(isListOf(isSavedPortion))(row.portions) &&
    isMissingOr(isPortion)(row.defaultPortion) &&
    isMissingOr(isPortion)(row.lastPortion) &&
    isMissingOr(isNutrients)(row.override),
  logs: (row) =>
    [...TARGET_KINDS, "quick"].includes(String(row.kind)) &&
    isText(row.name) &&
    isText(row.date) &&
    LocalDay_isValid(row.date as string) &&
    !Number.isNaN(Date.parse(String(row.at))) &&
    isText(row.sectionId) &&
    isNutrients(row.nutrients) &&
    isMissingOr(isNutrients)(row.fixed) &&
    isMissingOr(isServingWeight)(row.servingWeight) &&
    isPortion(row.portion) &&
    isUnknownList(row.unknown),
  days: (row) =>
    isText(row.date) &&
    LocalDay_isValid(row.date as string) &&
    isMissingOr((value) => Object.keys(DAY_TYPE_LABELS).includes(String(value)))(row.dayType),
  tags: (row) =>
    isText(row.name) &&
    isText(row.location) &&
    typeof row.enabled === "boolean" &&
    isMissingOr(isTagAction)(row.action),
  grocery: (row) => isListOf(isGroceryItem)(row.items),
  plan: (row) => isText(row.date) && isText(row.sectionId) && isText(row.recipeId) && isPositive(row.servings),
};

function hasOwnKey(table: IBackupTable, key: string, row: IRow): boolean {
  return key !== "__proto__" && (table === "days" ? row.date === key : row.id === key);
}

export type IBackupRead =
  | { success: true; backup: INutritionBackup; skipped: string[] }
  | { success: false; errors: string[] };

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
    const read = Backup_validate({ format: BACKUP_FORMAT, schemaVersion: json.schemaVersion, exportedAt: "", data });
    if (!read.success || read.skipped.length > 0) {
      return { success: false, errors: read.success ? read.skipped : read.errors };
    }
    return { ...read, backup: { ...read.backup, single: true } };
  }
  if (json.format !== BACKUP_FORMAT || !isRow(json.data)) {
    return { success: false, errors: ["This file isn't a nutrition backup or a recipe from this app."] };
  }
  if (typeof json.schemaVersion !== "number" || json.schemaVersion > BACKUP_VERSION) {
    return { success: false, errors: ["This backup comes from a newer version of the app. Update the app first."] };
  }
  const tables = json.data;
  const skipped = TABLES.flatMap((table) => tableErrors(table, tables[table]));
  const present = TABLES.filter((table) => tables[table] != null);
  const usable = Object.fromEntries(present.map((table) => [table, usableRows(table, tables[table])]));
  if (skipped.length > 0 && Object.values(usable).every((rows) => Object.keys(rows).length === 0)) {
    return { success: false, errors: skipped.slice(0, 8) };
  }
  const data = { ...tables, ...usable };
  return { success: true, backup: { ...json, data } as unknown as INutritionBackup, skipped };
}

function isUsable(table: IBackupTable, key: string, row: unknown): boolean {
  return isRow(row) && hasOwnKey(table, key, row) && CHECKS[table](row);
}

function usableRows(table: IBackupTable, value: unknown): IRow {
  const rows = isRow(value) ? Object.entries(value) : [];
  return Object.fromEntries(rows.filter(([key, row]) => isUsable(table, key, row)));
}

function tableErrors(table: IBackupTable, value: unknown): string[] {
  if (value == null) {
    return [];
  }
  if (!isRow(value)) {
    return [`"${table}" isn't a list the app can read.`];
  }
  return Object.entries(value)
    .filter(([key, row]) => !isUsable(table, key, row))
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

const OWN_PLACE: (keyof INutritionSettings)[] = [
  "setupDone",
  "updatedAt",
  "lastBackupAt",
  "backupSnoozedAt",
  "recipeFilter",
  "recipeSort",
];

function comparable(settings: INutritionSettings): string {
  const keys = (Object.keys(Settings_defaults()) as (keyof INutritionSettings)[]).filter(
    (key) => !OWN_PLACE.includes(key)
  );
  return JSON.stringify(keys.map((key) => settings[key]));
}

function hasTargets(settings: INutritionSettings): boolean {
  return Object.values(settings.targets).some((targets) => Object.values(targets).some(Target_isSet));
}

export function Backup_wantsSettings(current: INutritionData, backup: INutritionBackup): boolean {
  return backup.data.settings != null && comparable(current.settings) === comparable(Settings_defaults());
}

// Without a choice from the person, a file only fills in settings that this device doesn't have yet.
function mergedSettings(
  current: INutritionData,
  backup: INutritionBackup,
  choice: boolean | undefined
): INutritionSettings {
  if (backup.data.settings == null || choice === false) {
    return current.settings;
  }
  const theirs = Settings_merge(backup.data.settings);
  if (choice || Backup_wantsSettings(current, backup)) {
    return theirs;
  }
  return hasTargets(current.settings)
    ? current.settings
    : { ...current.settings, targets: theirs.targets, schedule: theirs.schedule };
}

// A shared recipe never replaces your own copy of it, or the numbers of a food you already have.
function sharedRecipe(current: INutritionData, backup: INutritionBackup): INutritionBackup {
  const [theirs] = Object.values(backup.data.recipes ?? {});
  const foods = Object.entries(backup.data.foods ?? {}).filter(([id]) => current.foods[id] == null);
  const mine = theirs != null ? current.recipes[theirs.id] : undefined;
  const { versionOf: _versionOf, defaultVersionId: _default, deletedAt: _deleted, ...plain } = theirs;
  const { deletedAt, ...kept } = mine ?? {};
  const isNew = mine == null || (deletedAt != null && Recipe_isSame(plain, kept as IRecipe));
  const id = `${plain.id.slice(0, 60)}-${textHash(JSON.stringify({ ...plain, updatedAt: 0 }))}`;
  const removed = current.recipes[id]?.deletedAt != null ? stamp(current.recipes[id]) + 1 : 0;
  const copy = {
    ...plain,
    id,
    origin: "custom" as const,
    name: `${plain.name} (shared)`,
    updatedAt: Math.max(plain.updatedAt ?? 0, removed),
  };
  const row = isNew ? { ...plain, updatedAt: Math.max(plain.updatedAt ?? 0, stamp(mine ?? {}) + 1) } : copy;
  const recipes = mine != null && Recipe_isSame(plain, mine) ? {} : { [row.id]: row };
  return { ...backup, data: { recipes, foods: Object.fromEntries(foods) } };
}

function textHash(text: string): string {
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % 4294967291;
  }
  return hash.toString(36);
}

const REMEMBERED = ["favorite", "lastPortion", "defaultPortion", "portions"];

function withRemembered(row: unknown, other: unknown): unknown {
  const missing = REMEMBERED.filter((key) => (row as IRow)[key] == null && (other as IRow | undefined)?.[key] != null);
  return missing.length === 0
    ? row
    : { ...(row as IRow), ...Object.fromEntries(missing.map((key) => [key, (other as IRow)[key]])) };
}

export function Backup_planMerge(current: INutritionData, file: INutritionBackup, withSettings?: boolean): IImportPlan {
  const backup = file.single ? sharedRecipe(current, file) : file;
  const plan: IImportPlan = { writes: [], counts: emptyCounts() };
  for (const table of TABLES) {
    const mine = current[table] as Record<string, unknown>;
    for (const [key, theirs] of Object.entries(backup.data[table] ?? {})) {
      const existing = mine[key];
      const keepsMine = existing != null && stamp(theirs) <= stamp(existing);
      const value = keepsMine ? withRemembered(existing, theirs) : withRemembered(theirs, existing);
      if (value === existing) {
        plan.counts[table].same += 1;
        continue;
      }
      plan.counts[table][existing == null ? "added" : "updated"] += 1;
      plan.writes.push({ store: table, key, value });
    }
  }
  const settings = mergedSettings(current, backup, withSettings);
  if (JSON.stringify(settings) !== JSON.stringify(current.settings)) {
    plan.writes.push({ store: "settings", key: "settings", value: settings });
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
