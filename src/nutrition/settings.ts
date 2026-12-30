import { EMPTY_RECIPE_FILTER } from "./foodSearch";
import { Nutrients_known } from "./nutrients";
import { INutritionSettings, NUTRIENT_KEYS } from "./types";

export const DEFAULT_DEPARTMENTS = [
  "Produce",
  "Meat and Seafood",
  "Bakery and Bread",
  "Canned Goods",
  "Pantry",
  "International Foods",
  "Spices and Baking",
  "Frozen",
  "Refrigerated and Dairy Alternatives",
  "Other",
];

export function Settings_defaults(): INutritionSettings {
  return {
    setupDone: false,
    targets: { default: {}, training: {}, walking: {}, rest: {} },
    schedule: ["default", "default", "default", "default", "default", "default", "default"],
    workoutMakesTrainingDay: true,
    dairyFreeFirst: false,
    sections: [
      { id: "breakfast", name: "Breakfast", startMinute: 4 * 60 },
      { id: "lunch", name: "Lunch", startMinute: 11 * 60 },
      { id: "dinner", name: "Dinner", startMinute: 16 * 60 + 30 },
      { id: "snacks", name: "Snacks", startMinute: 20 * 60 + 30 },
    ],
    visibleNutrients: [...NUTRIENT_KEYS],
    units: "us",
    theme: "app",
    startScreen: "today",
    showUsuals: true,
    showSuggestions: true,
    haptics: true,
    confirmMs: 5000,
    duplicateMs: 10000,
    afterQuickLog: "today",
    riceWarning: true,
    keepAwake: true,
    recipeSort: "name",
    recipeFilter: EMPTY_RECIPE_FILTER,
    savedFilters: [],
    departments: [...DEFAULT_DEPARTMENTS],
    itemDepartments: {},
    staples: ["water", "salt", "black pepper", "salt and pepper"],
    workoutNudge: false,
    showInNav: true,
    showOnHome: true,
    checkIn: { enabled: false, baseUrl: "", kind: "attribute", value: "meal" },
    backupReminder: true,
  };
}

export type ISettingsGroup = "targets" | "dashboard" | "logging" | "recipes" | "grocery" | "checkIn";

const GROUP_KEYS: Record<ISettingsGroup, (keyof INutritionSettings)[]> = {
  targets: ["targets", "schedule", "workoutMakesTrainingDay"],
  dashboard: [
    "visibleNutrients",
    "showUsuals",
    "showSuggestions",
    "startScreen",
    "theme",
    "units",
    "sections",
    "showInNav",
    "showOnHome",
  ],
  logging: ["haptics", "confirmMs", "duplicateMs", "afterQuickLog", "riceWarning", "dairyFreeFirst", "workoutNudge"],
  recipes: ["recipeSort", "recipeFilter", "savedFilters", "keepAwake"],
  grocery: ["departments", "itemDepartments", "staples"],
  checkIn: ["checkIn"],
};

export function Settings_resetGroup(settings: INutritionSettings, group: ISettingsGroup): INutritionSettings {
  const defaults = Settings_defaults();
  const next: INutritionSettings = { ...settings };
  for (const key of GROUP_KEYS[group]) {
    Object.assign(next, { [key]: defaults[key] });
  }
  return next;
}

type IRow = Record<string, unknown>;

function isRow(value: unknown): value is IRow {
  return typeof value === "object" && value != null && !Array.isArray(value);
}

const isText = (value: unknown): boolean => typeof value === "string";

function isRange(value: unknown): boolean {
  return isRow(value) && [value.min, value.max].every((limit) => limit == null || Nutrients_known(limit));
}

function isTargets(value: unknown): boolean {
  return isRow(value) && Object.values(value).every((range) => range == null || isRange(range));
}

const DAY_TYPES = ["default", "training", "walking", "rest"];

const isTextList = (value: unknown): boolean => Array.isArray(value) && value.every(isText);

const oneOf =
  (...choices: string[]) =>
  (value: unknown): boolean =>
    choices.includes(String(value));

const isFilter = (value: unknown): boolean => isRow(value) && isTextList(value.tags);

const SHAPES: Partial<Record<keyof INutritionSettings, (value: unknown) => boolean>> = {
  targets: (value) => isRow(value) && Object.values(value).every(isTargets),
  schedule: (value) => Array.isArray(value) && value.length === 7 && value.every(oneOf(...DAY_TYPES)),
  sections: (value) =>
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((row) => isRow(row) && isText(row.id) && isText(row.name) && Nutrients_known(row.startMinute)),
  visibleNutrients: (value) => Array.isArray(value) && value.every(oneOf(...NUTRIENT_KEYS)),
  units: oneOf("us", "metric"),
  theme: oneOf("app", "light", "dark"),
  startScreen: oneOf("today", "recipes", "grocery"),
  afterQuickLog: oneOf("today", "minimal"),
  recipeFilter: (value) => isRow(value) && (value.tags == null || isTextList(value.tags)),
  savedFilters: (value) =>
    Array.isArray(value) &&
    value.every((row) => isRow(row) && isText(row.id) && isText(row.name) && isFilter(row.filter)),
  departments: isTextList,
  staples: isTextList,
  itemDepartments: (value) => isRow(value) && Object.values(value).every(isText),
};

// A damaged setting falls back to its default, so a bad file can't stop the food log from opening.
export function Settings_merge(raw: unknown): INutritionSettings {
  const defaults = Settings_defaults();
  if (!isRow(raw)) {
    return defaults;
  }
  const usable = Object.entries(raw).filter(([name, value]) => {
    const key = name as keyof INutritionSettings;
    const fallback = defaults[key];
    return value != null && (SHAPES[key]?.(value) ?? (fallback == null || typeof value === typeof fallback));
  });
  const stored = Object.fromEntries(usable) as Partial<INutritionSettings>;
  return {
    ...defaults,
    ...stored,
    targets: { ...defaults.targets, ...stored.targets },
    checkIn: { ...defaults.checkIn, ...stored.checkIn },
    recipeFilter: { ...defaults.recipeFilter, ...stored.recipeFilter },
  };
}

export function Settings_backupDue(settings: INutritionSettings, logCount: number, now: number): boolean {
  if (!settings.backupReminder || logCount < 20) {
    return false;
  }
  const month = 30 * 24 * 60 * 60 * 1000;
  const last = Math.max(settings.lastBackupAt ?? 0, settings.backupSnoozedAt ?? 0);
  return now - last > month;
}
