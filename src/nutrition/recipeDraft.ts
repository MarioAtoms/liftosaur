import { Amount_convertibleUnits } from "./amounts";
import {
  Ingredient_convert,
  Ingredient_describe,
  Ingredient_fromFood,
  Ingredient_grams,
  Ingredient_swap,
  Recipe_displayName,
  Recipe_empty,
  Recipe_saveAsVersion,
  Recipe_scale,
} from "./recipes";
import { Seed_recipe } from "./seed";
import { IFood, IIngredient, ILogEntry, INutritionData, INutritionWrite, IRecipe } from "./types";

export function Draft_swap(recipe: IRecipe, ingredientId: string, food: IFood, grams: number): IRecipe {
  return Draft_update(recipe, ingredientId, (item) => Ingredient_swap(item, food, grams));
}

export function Draft_update(
  recipe: IRecipe,
  ingredientId: string,
  change: (ingredient: IIngredient) => IIngredient
): IRecipe {
  return {
    ...recipe,
    ingredients: recipe.ingredients.map((item) => (item.id === ingredientId ? change(item) : item)),
  };
}

export function Draft_remove(recipe: IRecipe, ingredientId: string): IRecipe {
  return { ...recipe, ingredients: recipe.ingredients.filter((item) => item.id !== ingredientId) };
}

export function Draft_add(recipe: IRecipe, id: string, food: IFood, grams: number): IRecipe {
  return { ...recipe, ingredients: [...recipe.ingredients, Ingredient_fromFood(id, food, grams)] };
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
  return { ...recipe, ingredients: [...recipe.ingredients, ingredient] };
}

export function Draft_units(ingredient: IIngredient, foods: Record<string, IFood>): string[] {
  const food = ingredient.parts.length === 1 ? foods[ingredient.parts[0].foodId] : undefined;
  return Amount_convertibleUnits(ingredient.unit, food);
}

export function Draft_convert(ingredient: IIngredient, unit: string, foods: Record<string, IFood>): IIngredient {
  const food = ingredient.parts.length === 1 ? foods[ingredient.parts[0].foodId] : undefined;
  return Ingredient_convert(ingredient, unit, food) ?? ingredient;
}

export function Draft_rename(ingredient: IIngredient, name: string): IIngredient {
  const next = { ...ingredient, name };
  return { ...next, text: Ingredient_describe(next) };
}

export function Draft_toBatch(shown: IRecipe, servings: number): IRecipe {
  return Recipe_scale(shown, servings);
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
  const items = meal?.items ?? (food != null ? [{ kind: "food" as const, id: food.id, ...entry.portion }] : []);
  const ingredients = items.flatMap((item): IIngredient[] => {
    const row = item.kind === "food" ? data.foods[item.id] : undefined;
    if (item.kind !== "food" || row == null) {
      return [];
    }
    const grams = item.grams ?? (item.servings ?? 1) * (row.servingGrams ?? 0);
    return grams > 0 ? [Ingredient_fromFood(item.id, row, grams)] : [];
  });
  return { ...recipe, ingredients, override: entry.nutrients };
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

export function Draft_canWeigh(ingredient: IIngredient): boolean {
  return Ingredient_grams(ingredient) > 0;
}
