import { Amount_convertibleUnits, Amount_toGrams } from "./amounts";
import {
  Ingredient_convert,
  Ingredient_describe,
  Ingredient_fromFood,
  Ingredient_scale,
  Ingredient_swap,
  Recipe_displayName,
  Recipe_empty,
  Recipe_forLogging,
  Recipe_perServing,
  Recipe_saveAsVersion,
  Recipe_scale,
  Recipe_withIngredients,
} from "./recipes";
import { Nutrients_scale } from "./nutrients";
import { Seed_recipe } from "./seed";
import {
  IFood,
  IIngredient,
  ILogEntry,
  IMealItem,
  INutritionData,
  INutritionWrite,
  IPortion,
  IRecipe,
  NUTRIENT_KEYS,
} from "./types";

export function Draft_swap(recipe: IRecipe, ingredientId: string, food: IFood, portion: IPortion): IRecipe {
  return Draft_update(recipe, ingredientId, (item) => Ingredient_swap(item, food, portion));
}

export function Draft_update(
  recipe: IRecipe,
  ingredientId: string,
  change: (ingredient: IIngredient) => IIngredient
): IRecipe {
  const ingredients = recipe.ingredients.map((item) => (item.id === ingredientId ? change(item) : item));
  return Recipe_withIngredients(recipe, ingredients);
}

export function Draft_remove(recipe: IRecipe, ingredientId: string): IRecipe {
  const ingredients = recipe.ingredients.filter((item) => item.id !== ingredientId);
  return Recipe_withIngredients(recipe, ingredients);
}

export function Draft_add(recipe: IRecipe, id: string, food: IFood, portion: IPortion): IRecipe {
  return Recipe_withIngredients(recipe, [...recipe.ingredients, Ingredient_fromFood(id, food, portion)]);
}

export function Draft_addText(recipe: IRecipe, id: string, text: string): IRecipe {
  const ingredient: IIngredient = {
    id,
    text: text.trim(),
    amount: null,
    unit: null,
    name: text.trim(),
    department: "Other",
    parts: [],
    nutrients: {},
  };
  return Recipe_withIngredients(recipe, [...recipe.ingredients, ingredient]);
}

const FREE_UNITS = ["item", "g", "oz", "tsp", "tbsp", "cup", "can", "slice"];

export function Draft_units(ingredient: IIngredient, foods: Record<string, IFood>): string[] {
  const food = ingredient.parts.length === 1 ? foods[ingredient.parts[0].foodId] : undefined;
  if (ingredient.parts.length === 0) {
    const own = ingredient.unit != null && !FREE_UNITS.includes(ingredient.unit) ? [ingredient.unit] : [];
    return [...own, ...FREE_UNITS];
  }
  return ingredient.amount == null
    ? FREE_UNITS.filter((unit) => Amount_toGrams(1, unit, food) != null)
    : Amount_convertibleUnits(ingredient.unit, food);
}

export function Draft_convert(ingredient: IIngredient, unit: string, foods: Record<string, IFood>): IIngredient {
  if (ingredient.parts.length === 0 || ingredient.amount == null) {
    const next = { ...ingredient, unit };
    return { ...next, text: Ingredient_describe(next) };
  }
  const food = ingredient.parts.length === 1 ? foods[ingredient.parts[0].foodId] : undefined;
  return Ingredient_convert(ingredient, unit, food) ?? ingredient;
}

export function Draft_rename(ingredient: IIngredient, name: string): IIngredient {
  const next = { ...ingredient, name };
  return { ...next, text: Ingredient_describe(next) };
}

export function Draft_atOwnServings(current: IRecipe, shown: IRecipe, changed: IRecipe): IRecipe {
  const own = new Map(current.ingredients.map((item) => [item.id, item]));
  const before = new Map(shown.ingredients.map((item) => [item.id, item]));
  const factor = current.servings / shown.servings;
  return {
    ...changed,
    servings: current.servings,
    cookedGrams: changed.cookedGrams != null ? current.cookedGrams : undefined,
    ingredients: changed.ingredients.map((item) =>
      item === before.get(item.id) ? own.get(item.id)! : Ingredient_scale(item, factor)
    ),
  };
}

export function Draft_differences(base: IRecipe, other: IRecipe): { removed: string[]; added: string[] } {
  const left = base.ingredients.map((item) => item.text);
  const right = other.ingredients.map((item) => item.text);
  return {
    removed: left.filter((text) => !right.includes(text)),
    added: right.filter((text) => !left.includes(text)),
  };
}

export function Draft_fromEntry(entry: ILogEntry, id: string, data: INutritionData, now: number): IRecipe {
  const recipe = { ...Recipe_empty(id, now), name: entry.name, servings: 1 };
  const meal = entry.kind === "meal" && entry.refId != null ? data.meals[entry.refId] : undefined;
  const food = entry.kind === "food" && entry.refId != null ? data.foods[entry.refId] : undefined;
  const items: IMealItem[] = meal?.items ?? (food != null ? [{ kind: "food", id: food.id }] : []);
  const portion = food != null ? { ...entry.portion } : { servings: 1, ...entry.portion };
  const ingredients = items.flatMap((item, index) => itemIngredients(item, portion, `${index}`, data));
  const built = { ...recipe, ingredients };
  const total = Recipe_perServing(built, data.foods).nutrients;
  const matches = NUTRIENT_KEYS.every((key) => Math.abs((total[key] ?? -1) - (entry.nutrients[key] ?? -1)) < 0.5);
  return matches && ingredients.length > 0 ? built : { ...built, override: entry.nutrients };
}

function itemIngredients(item: IMealItem, portion: IPortion, prefix: string, data: INutritionData): IIngredient[] {
  const times = portion.servings ?? 1;
  if (item.kind === "custom") {
    const ingredient: IIngredient = {
      id: prefix,
      text: item.name,
      amount: null,
      unit: null,
      name: item.name,
      department: "Other",
      parts: [],
      nutrients: Nutrients_scale(item.nutrients, times),
    };
    return [ingredient];
  }
  if (item.kind === "recipe") {
    const recipe = data.recipes[item.id];
    const used = recipe != null ? Recipe_forLogging(recipe, data.recipes) : undefined;
    const rows = used != null ? Recipe_scale(used, item.servings * times).ingredients : [];
    return rows.map((row) => ({ ...row, id: `${prefix}-${row.id}` }));
  }
  const food = data.foods[item.id];
  if (food == null) {
    return [];
  }
  if (item.grams != null) {
    return [Ingredient_fromFood(prefix, food, { grams: item.grams * times })];
  }
  return [Ingredient_fromFood(prefix, food, item.servings != null ? { servings: item.servings * times } : portion)];
}

export function Draft_versionWrites(
  data: INutritionData,
  draft: IRecipe,
  version: { id: string; name: string; makeDefault: boolean },
  now: number
): INutritionWrite[] {
  const saved = Recipe_saveAsVersion(draft, version.id, version.name, now);
  const root = data.recipes[saved.versionOf!];
  const writes: INutritionWrite[] = [{ store: "recipes", key: saved.id, value: saved }];
  if (version.makeDefault && root != null) {
    writes.push({ store: "recipes", key: root.id, value: { ...root, defaultVersionId: saved.id, updatedAt: now } });
  }
  return writes;
}

export function Draft_original(recipe: IRecipe): IRecipe | undefined {
  const seed = recipe.versionOf == null ? Seed_recipe(recipe.id) : undefined;
  return seed != null ? { ...seed, favorite: recipe.favorite, defaultVersionId: recipe.defaultVersionId } : undefined;
}

export function Draft_isChanged(recipe: IRecipe): boolean {
  const original = Draft_original(recipe);
  if (original == null) {
    return false;
  }
  const keys = ["name", "servings", "ingredients", "steps", "notes", "override", "tags", "cuisine", "time"] as const;
  return keys.some((key) => JSON.stringify(recipe[key]) !== JSON.stringify(original[key]));
}

export function Draft_deleteWrites(data: INutritionData, recipe: IRecipe, now: number): INutritionWrite[] {
  const root = recipe.versionOf != null ? data.recipes[recipe.versionOf] : undefined;
  const writes: INutritionWrite[] = [
    { store: "recipes", key: recipe.id, value: { ...recipe, deletedAt: now, updatedAt: now } },
  ];
  if (root?.defaultVersionId === recipe.id) {
    writes.push({
      store: "recipes",
      key: root.id,
      value: { ...root, defaultVersionId: undefined, updatedAt: now },
    });
  }
  return writes;
}

export function Draft_label(recipe: IRecipe): string {
  return recipe.versionName ?? (recipe.versionOf == null ? "Original" : Recipe_displayName(recipe));
}
