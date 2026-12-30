export const NUTRIENT_KEYS = ["calories", "protein", "carbs", "fat", "fiber", "satFat"] as const;
export type INutrientKey = (typeof NUTRIENT_KEYS)[number];
export type INutrients = Partial<Record<INutrientKey, number>>;

export interface INutritionTotal {
  nutrients: INutrients;
  unknown: INutrientKey[];
}

export interface IFoodPortion {
  label: string;
  grams: number;
}

export interface IFood {
  id: string;
  name: string;
  brand?: string;
  source: string;
  fdcId?: number;
  estimated?: boolean;
  note?: string;
  per?: "100g" | "100ml" | "serving";
  servingLabel?: string;
  servingGrams?: number;
  nutrients: INutrients;
  portions?: IFoodPortion[];
  gramsPerMl?: number;
  gramsPerItem?: number;
  barcode?: string;
  dairy?: boolean;
  department?: string;
  origin?: "seed" | "custom" | "usda" | "off";
  favorite?: boolean;
  deletedAt?: number;
  updatedAt?: number;
}

export interface IIngredientPart {
  foodId: string;
  grams: number;
  servings?: number;
}

export interface IPackageSize {
  amount: number;
  unit: string;
}

export interface IIngredient {
  id: string;
  text: string;
  originalText?: string;
  amount: number | null;
  amountMax?: number;
  unit: string | null;
  name: string;
  preparation?: string;
  optional?: boolean;
  sharing?: boolean;
  department: string;
  packageSize?: IPackageSize;
  alternatives?: string[];
  weighedFrom?: { amount: number; unit: string; grams: number };
  parts: IIngredientPart[];
  nutrients?: INutrients;
}

export interface IRecipeSource {
  publisher?: string;
  title?: string;
  url?: string;
}

export interface IPortion {
  servings?: number;
  grams?: number;
  cooked?: boolean;
}

export interface IRecipe {
  id: string;
  name: string;
  cuisine: string;
  section?: string;
  mealTypes: string[];
  servings: number;
  time: string;
  timeMinutes: number;
  timeIsPartial?: boolean;
  ingredients: IIngredient[];
  steps: string[];
  notes: string;
  sharingNotes?: string;
  tags: string[];
  bookPerServing?: INutrients;
  source?: IRecipeSource;
  photo?: string;
  override?: INutrients;
  cookedGrams?: number;
  versionOf?: string;
  versionName?: string;
  defaultVersionId?: string;
  origin?: "seed" | "custom";
  favorite?: boolean;
  archived?: boolean;
  deletedAt?: number;
  lastPortion?: IPortion;
  updatedAt?: number;
}

export type IMealItem =
  | { kind: "food"; id: string; grams?: number; servings?: number }
  | { kind: "recipe"; id: string; servings: number }
  | { kind: "custom"; name: string; nutrients: INutrients; unknown?: INutrientKey[] };

export interface ISavedPortion {
  name: string;
  grams: number;
}

export interface ISavedMeal {
  id: string;
  name: string;
  items: IMealItem[];
  override?: INutrients;
  notes?: string;
  pinned?: boolean;
  order?: number;
  favorite?: boolean;
  origin?: "seed" | "custom";
  portions?: ISavedPortion[];
  defaultPortion?: IPortion;
  lastPortion?: IPortion;
  sectionId?: string;
  deletedAt?: number;
  updatedAt?: number;
}

export type ITargetKind = "recipe" | "food" | "meal";

export interface ILogEntry {
  id: string;
  date: string;
  at: string;
  sectionId: string;
  kind: ITargetKind | "quick";
  refId?: string;
  name: string;
  portion: IPortion;
  nutrients: INutrients;
  unknown: INutrientKey[];
  estimated: boolean;
  containsRice?: boolean;
  adjusted?: boolean;
  servingWeight?: { raw?: number; cooked?: number };
  fixed?: INutrients;
  via: "tap" | "nfc" | "link" | "copy" | "import";
  updatedAt?: number;
}

export type IDayTypeId = "default" | "training" | "walking" | "rest";

export interface IDayRecord {
  date: string;
  dayType?: IDayTypeId;
  excluded?: boolean;
  updatedAt?: number;
}

export interface IRange {
  min?: number;
  max?: number;
}

export type ITargets = Partial<Record<INutrientKey, IRange>>;

export interface IMealSection {
  id: string;
  name: string;
  startMinute: number;
  hidden?: boolean;
}

export type ITagAction =
  | { type: "log"; kind: ITargetKind; id: string; portion?: IPortion; sectionId?: string }
  | { type: "repeat-last" }
  | { type: "copy-yesterday" }
  | { type: "open"; screen: ILinkScreen };

export interface INfcTag {
  id: string;
  name: string;
  location: string;
  action?: ITagAction;
  enabled: boolean;
  createdAt: number;
  writtenAt?: number;
  lastUsedAt?: number;
  deletedAt?: number;
  updatedAt?: number;
}

export type ILinkScreen =
  | "today"
  | "recipes"
  | "recipe"
  | "favorites"
  | "grocery"
  | "nfc"
  | "reports"
  | "plan"
  | "usuals";

export interface IGroceryQuantity {
  amount: number;
  unit: string;
}

export interface IGroceryItem {
  id: string;
  key: string;
  name: string;
  department: string;
  quantities: IGroceryQuantity[];
  notes: string[];
  from: string[];
  checked?: boolean;
  have?: boolean;
  custom?: boolean;
}

export interface IGroceryList {
  id: string;
  items: IGroceryItem[];
  updatedAt: number;
}

export interface IPlannedMeal {
  id: string;
  date: string;
  sectionId: string;
  recipeId: string;
  servings: number;
  updatedAt?: number;
}

export type IRecipeSort = "name" | "protein" | "calories" | "time" | "favorites" | "recent";

export interface IRecipeFilter {
  query: string;
  mealType?: string;
  cuisine?: string;
  tags: string[];
  favoritesOnly: boolean;
  archived: boolean;
  minProtein?: number;
  maxCalories?: number;
  maxMinutes?: number;
}

export interface ISavedFilter {
  id: string;
  name: string;
  filter: IRecipeFilter;
  sort: IRecipeSort;
}

export interface ICheckInSettings {
  enabled: boolean;
  baseUrl: string;
  kind: "attribute" | "task";
  value: string;
}

export interface INutritionSettings {
  setupDone: boolean;
  targets: Record<IDayTypeId, ITargets>;
  schedule: IDayTypeId[];
  workoutMakesTrainingDay: boolean;
  dairyFreeFirst: boolean;
  sections: IMealSection[];
  visibleNutrients: INutrientKey[];
  units: "us" | "metric";
  theme: "app" | "light" | "dark";
  startScreen: "today" | "recipes" | "grocery";
  showUsuals: boolean;
  showSuggestions: boolean;
  haptics: boolean;
  confirmMs: number;
  duplicateMs: number;
  afterQuickLog: "today" | "minimal";
  riceWarning: boolean;
  keepAwake: boolean;
  recipeSort: IRecipeSort;
  recipeFilter: IRecipeFilter;
  savedFilters: ISavedFilter[];
  departments: string[];
  itemDepartments: Record<string, string>;
  staples: string[];
  workoutNudge: boolean;
  showInNav: boolean;
  showOnHome: boolean;
  checkIn: ICheckInSettings;
  backupReminder: boolean;
  lastBackupAt?: number;
  backupSnoozedAt?: number;
  updatedAt?: number;
}

export interface INutritionMeta {
  seededRecipes: string[];
  seededFoods: string[];
  seededMeals: string[];
}

export interface INutritionData {
  recipes: Record<string, IRecipe>;
  foods: Record<string, IFood>;
  meals: Record<string, ISavedMeal>;
  logs: Record<string, ILogEntry>;
  days: Record<string, IDayRecord>;
  tags: Record<string, INfcTag>;
  grocery: Record<string, IGroceryList>;
  plan: Record<string, IPlannedMeal>;
  settings: INutritionSettings;
  meta: INutritionMeta;
}

export type INutritionStoreName =
  | "recipes"
  | "foods"
  | "meals"
  | "logs"
  | "days"
  | "tags"
  | "grocery"
  | "plan"
  | "settings"
  | "meta";

export interface INutritionWrite {
  store: INutritionStoreName;
  key: string;
  value: unknown;
  keepStamp?: boolean;
}
