import { Amount_convert, Amount_format, Amount_kind, Amount_toGrams, Amount_unitLabel } from "./amounts";
import { Nutrients_known, Nutrients_scale, Nutrients_scaleTotal, Nutrients_sum, Nutrients_total } from "./nutrients";
import { IFood, IIngredient, IIngredientPart, INutritionTotal, IPortion, IRecipe, NUTRIENT_KEYS } from "./types";

// A food known only by the serving, with no weight, keeps its amount in servings.
function partFor(food: IFood, portion: IPortion): IIngredientPart {
  if (portion.grams != null) {
    return { foodId: food.id, grams: portion.grams };
  }
  const servings = portion.servings ?? 1;
  return food.servingGrams != null
    ? { foodId: food.id, grams: servings * food.servingGrams }
    : { foodId: food.id, grams: 0, servings };
}

function partFactor(part: IIngredientPart, food: IFood): number | undefined {
  if (food.per !== "serving") {
    const grams =
      part.servings == null ? part.grams : food.servingGrams != null ? part.servings * food.servingGrams : undefined;
    return grams != null ? grams / 100 : undefined;
  }
  return part.servings ?? (food.servingGrams != null ? part.grams / food.servingGrams : undefined);
}

export function Ingredient_total(ingredient: IIngredient, foods: Record<string, IFood>): INutritionTotal {
  if (ingredient.nutrients != null) {
    return Nutrients_total(ingredient.nutrients);
  }
  if (ingredient.parts.length === 0) {
    return Nutrients_sum([]);
  }
  return Nutrients_sum(
    ingredient.parts.map((part) => {
      const food = foods[part.foodId];
      if (food == null) {
        return Nutrients_total({});
      }
      const factor = partFactor(part, food);
      return Nutrients_total(factor != null ? Nutrients_scale(food.nutrients, factor) : {});
    })
  );
}

export function Recipe_calculated(recipe: IRecipe, foods: Record<string, IFood>): INutritionTotal {
  return Nutrients_sum(
    recipe.ingredients.filter((ingredient) => !ingredient.sharing).map((item) => Ingredient_total(item, foods))
  );
}

export function Recipe_calculatedPerServing(recipe: IRecipe, foods: Record<string, IFood>): INutritionTotal {
  return Nutrients_scaleTotal(Recipe_calculated(recipe, foods), 1 / Math.max(recipe.servings, 0.01));
}

export function Recipe_perServing(recipe: IRecipe, foods: Record<string, IFood>): INutritionTotal {
  const calculated = Recipe_calculatedPerServing(recipe, foods);
  if (recipe.override == null) {
    return calculated;
  }
  const nutrients = { ...calculated.nutrients };
  const unknown = calculated.unknown.filter((key) => !Nutrients_known(recipe.override?.[key]));
  for (const key of NUTRIENT_KEYS) {
    const value = recipe.override[key];
    if (Nutrients_known(value)) {
      nutrients[key] = value;
    }
  }
  return { nutrients, unknown };
}

export function Recipe_batchGrams(recipe: IRecipe, cooked: boolean = false): number {
  if (cooked) {
    return recipe.cookedGrams ?? 0;
  }
  const weights = recipe.ingredients.filter((ingredient) => !ingredient.sharing).map(ingredientWeight);
  return weights.reduce<number>((sum, weight) => sum + (weight ?? NaN), 0) || 0;
}

const SPOON_OR_LESS = ["tsp", "tbsp", "pinch", "to taste"];
const WATER: Pick<IFood, "gramsPerMl"> = { gramsPerMl: 1 };

function ingredientWeight(ingredient: IIngredient): number | undefined {
  const { amount, unit, name, parts } = ingredient;
  if (parts.length > 0) {
    return parts.some((part) => part.servings != null) ? undefined : Ingredient_grams(ingredient);
  }
  const food = /\bwater\b/i.test(name) ? (WATER as IFood) : undefined;
  const grams = amount != null ? Amount_toGrams(amount, unit, food) : undefined;
  return grams ?? (amount == null || unit == null || SPOON_OR_LESS.includes(unit) ? 0 : undefined);
}

export function Recipe_withIngredients(recipe: IRecipe, ingredients: IIngredient[]): IRecipe {
  const next = { ...recipe, ingredients };
  return weighed(ingredients) === weighed(recipe.ingredients) ? next : { ...next, cookedGrams: undefined };
}

// Seasonings count as no weight, so changing one keeps the weight of the cooked batch.
function weighed(ingredients: IIngredient[]): string {
  const rows = ingredients
    .filter((ingredient) => !ingredient.sharing)
    .map((ingredient) =>
      ingredient.parts.length > 0
        ? ingredient.parts
        : (ingredientWeight(ingredient) ?? `${ingredient.amount} ${ingredient.unit}`)
    );
  return JSON.stringify(rows.filter((row) => row !== 0));
}

export function Recipe_servingWeight(recipe: IRecipe): { raw?: number; cooked?: number } {
  const [raw, cooked] = [false, true].map(
    (isCooked) => Recipe_batchGrams(recipe, isCooked) / Math.max(recipe.servings, 0.01) || undefined
  );
  return { ...(raw != null && { raw }), ...(cooked != null && { cooked }) };
}

const OWN_USE = ["favorite", "lastPortion", "updatedAt", "defaultVersionId", "versionOf"];

export function Recipe_isSame(one: IRecipe, other: IRecipe | undefined): boolean {
  const text = (recipe: IRecipe | undefined): string =>
    JSON.stringify(
      Object.entries(recipe ?? {})
        .filter(([key, value]) => value != null && !OWN_USE.includes(key))
        .sort()
    );
  return one === other || text(one) === text(other);
}

export function Recipe_canMeasure(recipe: IRecipe, portion: IPortion): boolean {
  return portion.grams == null || Recipe_batchGrams(recipe, portion.cooked) > 0;
}

export function Recipe_portionServings(recipe: IRecipe, portion: IPortion): number {
  if (portion.grams != null) {
    const perServing = Recipe_batchGrams(recipe, portion.cooked) / Math.max(recipe.servings, 0.01);
    return perServing > 0 ? portion.grams / perServing : 0;
  }
  return portion.servings ?? 1;
}

export function Recipe_forPortion(recipe: IRecipe, portion: IPortion, foods: Record<string, IFood>): INutritionTotal {
  return Nutrients_scaleTotal(Recipe_perServing(recipe, foods), Recipe_portionServings(recipe, portion));
}

function scalePart(part: IIngredientPart, factor: number): IIngredientPart {
  const scaled = { ...part, grams: part.grams * factor };
  return part.servings != null ? { ...scaled, servings: part.servings * factor } : scaled;
}

export function Ingredient_scale(ingredient: IIngredient, factor: number): IIngredient {
  if (factor === 1) {
    return ingredient;
  }
  const scaled: IIngredient = {
    ...ingredient,
    amount: ingredient.amount == null ? null : ingredient.amount * factor,
    parts: ingredient.parts.map((part) => scalePart(part, factor)),
  };
  if (ingredient.amountMax != null) {
    scaled.amountMax = ingredient.amountMax * factor;
  }
  if (ingredient.nutrients != null) {
    scaled.nutrients = Nutrients_scale(ingredient.nutrients, factor);
  }
  scaled.text = Ingredient_describe(scaled);
  return scaled;
}

export function Recipe_scale(recipe: IRecipe, servings: number): IRecipe {
  if (!(servings > 0) || servings === recipe.servings) {
    return recipe;
  }
  const factor = servings / recipe.servings;
  const ingredients = recipe.ingredients.map((item) => Ingredient_scale(item, factor));
  const scaled = { ...recipe, servings, ingredients };
  return recipe.cookedGrams != null ? { ...scaled, cookedGrams: recipe.cookedGrams * factor } : scaled;
}

export function Ingredient_describe(ingredient: IIngredient): string {
  const { amount, unit, name, preparation, packageSize } = ingredient;
  const tail = preparation != null && preparation !== "" && preparation !== "optional" ? `, ${preparation}` : "";
  const optional = ingredient.optional ? ", optional" : "";
  if (amount == null) {
    return `${name}${tail}${optional}`;
  }
  if (unit === "g protein") {
    return `${name}, an amount with ${Amount_format(amount, "g")} g protein`;
  }
  const range = ingredient.amountMax != null ? `–${Amount_format(ingredient.amountMax, unit)}` : "";
  const label = Amount_unitLabel(unit, ingredient.amountMax ?? amount);
  const size =
    unit === "can" && packageSize != null ? `(${Amount_format(packageSize.amount)} ${packageSize.unit})` : "";
  return `${[`${Amount_format(amount, unit)}${range}`, label, size, name].filter(Boolean).join(" ")}${tail}${optional}`;
}

export function Ingredient_displayUnits(
  ingredient: IIngredient,
  foods: Record<string, IFood>,
  units: "us" | "metric"
): string {
  if (units === "us" || ingredient.amount == null || ingredient.unit == null) {
    return ingredient.text;
  }
  const kind = Amount_kind(ingredient.unit);
  const food = ingredient.parts.length === 1 ? foods[ingredient.parts[0].foodId] : undefined;
  if (kind === "weight" && ingredient.unit !== "g" && ingredient.unit !== "kg") {
    return describeIn(ingredient, "g", food);
  }
  if (kind === "volume" && ingredient.unit === "cup") {
    return describeIn(ingredient, food?.gramsPerMl != null ? "g" : "ml", food);
  }
  return ingredient.text;
}

function describeIn(ingredient: IIngredient, unit: string, food: IFood | undefined): string {
  const converted = Ingredient_convert(ingredient, unit, food);
  return converted == null ? ingredient.text : converted.text;
}

export function Ingredient_convert(ingredient: IIngredient, unit: string, food?: IFood): IIngredient | undefined {
  if (ingredient.amount == null || ingredient.unit == null) {
    return undefined;
  }
  // The recipe's own weight for this line beats a general weight for the food.
  const counted =
    Amount_kind(unit) === "weight" && Amount_kind(ingredient.unit) !== "weight" ? ownGrams(ingredient) : 0;
  const amount =
    counted > 0
      ? Amount_convert(counted, "g", unit)
      : (amountBefore(ingredient, unit, food) ?? Amount_convert(ingredient.amount, ingredient.unit, unit, food));
  if (amount == null) {
    return undefined;
  }
  const next: IIngredient = { ...ingredient, amount, unit };
  if (counted > 0) {
    next.weighedFrom = { amount: ingredient.amount, unit: ingredient.unit, grams: counted };
  }
  if (ingredient.amountMax != null) {
    next.amountMax = ingredient.amountMax * (amount / ingredient.amount);
  }
  next.text = Ingredient_describe(next);
  return next;
}

// Going back from grams uses the same weight that gave the grams, so "1 small avocado" comes back as 1.
function amountBefore(ingredient: IIngredient, unit: string, food?: IFood): number | undefined {
  const { weighedFrom } = ingredient;
  if (weighedFrom == null || Amount_kind(unit) === "weight" || Amount_kind(ingredient.unit) !== "weight") {
    return undefined;
  }
  const amount = (weighedFrom.amount * ownGrams(ingredient)) / weighedFrom.grams;
  return Amount_convert(amount, weighedFrom.unit, unit, food);
}

function ownGrams(ingredient: IIngredient): number {
  return ingredient.parts.length === 1 && ingredient.parts[0].servings == null ? ingredient.parts[0].grams : 0;
}

export function Ingredient_grams(ingredient: IIngredient): number {
  return ingredient.parts.reduce((sum, part) => sum + part.grams, 0);
}

export function Ingredient_setAmount(
  ingredient: IIngredient,
  amount: number,
  unit: string | null,
  foods: Record<string, IFood>
): IIngredient {
  const next: IIngredient = { ...ingredient, amount, unit };
  delete next.amountMax;
  if (ingredient.parts.length > 0) {
    const food = ingredient.parts.length === 1 ? foods[ingredient.parts[0].foodId] : undefined;
    const sameUnit = unit === ingredient.unit && ingredient.amount != null && ingredient.amount > 0;
    const grams = Amount_toGrams(amount, unit, food);
    if (ownGrams(ingredient) > 0 && Amount_kind(unit) === "weight" && grams != null) {
      next.parts = [{ ...ingredient.parts[0], grams }];
    } else if (sameUnit) {
      next.parts = ingredient.parts.map((part) => scalePart(part, amount / (ingredient.amount as number)));
    } else if (grams != null) {
      const total = Ingredient_grams(ingredient);
      next.parts = ingredient.parts.map((part) => ({
        foodId: part.foodId,
        grams: total > 0 ? (part.grams / total) * grams : grams / ingredient.parts.length,
      }));
    } else {
      return ingredient;
    }
  }
  next.text = Ingredient_describe(next);
  return next;
}

function amountOf(part: IIngredientPart, food: IFood): { amount: number; unit: string } {
  return part.servings != null
    ? { amount: part.servings, unit: food.servingLabel ?? "serving" }
    : { amount: part.grams, unit: "g" };
}

export function Ingredient_swap(ingredient: IIngredient, food: IFood, portion: IPortion): IIngredient {
  const part = partFor(food, portion);
  const next: IIngredient = {
    id: ingredient.id,
    text: "",
    originalText: ingredient.originalText ?? ingredient.text,
    ...amountOf(part, food),
    name: Food_shortName(food),
    department: food.department ?? ingredient.department,
    parts: [part],
  };
  if (ingredient.preparation != null) {
    next.preparation = ingredient.preparation;
  }
  if (ingredient.optional) {
    next.optional = true;
  }
  if (ingredient.sharing) {
    next.sharing = true;
  }
  next.text = Ingredient_describe(next);
  return next;
}

export function Ingredient_fromFood(id: string, food: IFood, portion: IPortion): IIngredient {
  const part = partFor(food, portion);
  const ingredient: IIngredient = {
    id,
    text: "",
    ...amountOf(part, food),
    name: Food_shortName(food),
    department: food.department ?? "Other",
    parts: [part],
  };
  ingredient.text = Ingredient_describe(ingredient);
  return ingredient;
}

export function Food_shortName(food: IFood): string {
  const parts = food.name
    .replace(/\s*\(.*?\)/g, "")
    .split(",")
    .map((part) => part.trim());
  if (food.origin === "custom" || parts.length === 1) {
    return food.name;
  }
  return parts
    .slice(0, 3)
    .filter((part) => !/^(all types|year round average|all commercial varieties|unprepared)$/i.test(part))
    .join(", ");
}

export function Recipe_versions(recipe: IRecipe, recipes: Record<string, IRecipe>): IRecipe[] {
  const rootId = recipe.versionOf ?? recipe.id;
  const versions = Object.values(recipes)
    .filter((candidate) => candidate.versionOf === rootId && candidate.deletedAt == null)
    .sort((a, b) => (a.versionName ?? "").localeCompare(b.versionName ?? ""));
  const root = recipes[rootId];
  return root != null && root.deletedAt == null ? [root, ...versions] : versions;
}

export function Recipe_forLogging(recipe: IRecipe, recipes: Record<string, IRecipe>): IRecipe {
  const version = recipe.defaultVersionId != null ? recipes[recipe.defaultVersionId] : undefined;
  return version != null && version.deletedAt == null ? version : recipe;
}

export function Recipe_rootId(recipe: IRecipe): string {
  return recipe.versionOf ?? recipe.id;
}

// Versions sit under their original, so one whose original was deleted has to stand on its own.
export function Recipe_isListed(recipe: IRecipe, recipes: Record<string, IRecipe>): boolean {
  const root = recipe.versionOf != null ? recipes[recipe.versionOf] : undefined;
  return recipe.versionOf == null || root == null || root.deletedAt != null;
}

export function Recipe_displayName(recipe: IRecipe): string {
  return recipe.versionName != null ? `${recipe.name} (${recipe.versionName})` : recipe.name;
}

export function Recipe_saveAsVersion(recipe: IRecipe, id: string, versionName: string, now: number): IRecipe {
  const version: IRecipe = {
    ...recipe,
    id,
    versionOf: recipe.versionOf ?? recipe.id,
    versionName,
    origin: "custom",
    favorite: false,
    updatedAt: now,
  };
  delete version.defaultVersionId;
  delete version.bookPerServing;
  delete version.lastPortion;
  return version;
}

export function Recipe_duplicate(recipe: IRecipe, id: string, now: number): IRecipe {
  const copy: IRecipe = {
    ...recipe,
    id,
    name: `${recipe.name} copy`,
    origin: "custom",
    favorite: false,
    updatedAt: now,
  };
  delete copy.versionOf;
  delete copy.versionName;
  delete copy.defaultVersionId;
  delete copy.bookPerServing;
  delete copy.lastPortion;
  return copy;
}

export function Recipe_empty(id: string, now: number): IRecipe {
  return {
    id,
    name: "",
    cuisine: "",
    mealTypes: ["dinner"],
    servings: 2,
    time: "",
    timeMinutes: 0,
    ingredients: [],
    steps: [],
    notes: "",
    tags: [],
    origin: "custom",
    updatedAt: now,
  };
}

export function Recipe_validate(recipe: IRecipe): string | undefined {
  if (recipe.name.trim() === "") {
    return "Give the recipe a name.";
  }
  if (!(recipe.servings > 0)) {
    return "Servings must be more than zero.";
  }
  return undefined;
}
