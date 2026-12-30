import { Nutrients_scale, Nutrients_sum, Nutrients_total } from "./nutrients";
import { Seed_foods, Seed_meals } from "./seed";
import { IFood, IMealItem, INutrients, INutritionData, INutritionTotal, IPortion, IRecipe, ISavedMeal } from "./types";
import { Recipe_forLogging, Recipe_forPortion } from "./recipes";

const DAIRY =
  "milk|milkshake|buttermilk|cheese|cheesecake|cheddar|mozzarella|parmesan|gouda|provolone|brie|camembert|gruyere|swiss cheese|feta|cotija|queso|ricotta|mascarpone|yogh?urt|skyr|quark|butter|ghee|cream|creamer|whey|casein|kefir|half[- ]and[- ]half|custard|tzatziki|paneer|lactose[- ]free";
const PLANT =
  "soy|soya|oat|almond|coconut|rice|cashew|hemp|pea|peanut|nut|walnut|hazelnut|macadamia|sunflower|seed|cocoa|shea|apple|pumpkin|cookie|body";
const DAIRY_WORDS = new RegExp(`\\b(${DAIRY})\\b`, "i");
const PLANT_DAIRY = new RegExp(`\\b(${PLANT})\\s+(?:\\w+\\s+)?(${DAIRY})s?\\b`, "gi");
const NEVER_DAIRY = /\b(vegan|plant[- ]based|dairy[- ]free|non[- ]?dairy)\b/i;
const NOT_DAIRY = /\b(butter (beans?|lettuce)|cream of tartar)\b/gi;

export function Food_containsDairy(food: IFood): boolean {
  return food.dairy ?? Food_nameSuggestsDairy(`${food.name} ${food.brand ?? ""}`);
}

const PLANT_ONLY_PART = /^(soy|oat|almond|coconut|rice|cashew|hemp|pea)$/i;

export function Food_nameSuggestsDairy(name: string): boolean {
  const parts = name.split(/[,;()]|\bwith\b|\band\b/i).map((part) => part.trim());
  if (NEVER_DAIRY.test(name) || parts.some((part) => PLANT_ONLY_PART.test(part))) {
    return false;
  }
  return parts.some((part) => DAIRY_WORDS.test(part.replace(NOT_DAIRY, "").replace(PLANT_DAIRY, "")));
}

export function Food_servingLabel(food: IFood): string {
  return food.servingLabel ?? "serving";
}

export function Food_forPortion(food: IFood, portion: IPortion): INutritionTotal {
  const factor = Food_factor(food, portion);
  return Nutrients_total(factor != null ? Nutrients_scale(food.nutrients, factor) : {});
}

export function Food_canMeasure(food: IFood, portion: IPortion): boolean {
  return Food_factor(food, portion) != null;
}

function Food_factor(food: IFood, portion: IPortion): number | undefined {
  if (food.per === "serving") {
    if (portion.servings != null) {
      return portion.servings;
    }
    return food.servingGrams != null && portion.grams != null ? portion.grams / food.servingGrams : undefined;
  }
  if (portion.grams != null) {
    return portion.grams / 100;
  }
  const grams = food.servingGrams ?? food.portions?.[0]?.grams ?? food.gramsPerItem;
  return grams != null ? ((portion.servings ?? 1) * grams) / 100 : undefined;
}

export function Food_defaultPortion(food: IFood): IPortion {
  if (food.per === "serving") {
    return { servings: 1 };
  }
  return { grams: food.servingGrams ?? food.portions?.[0]?.grams ?? food.gramsPerItem ?? 100 };
}

export function MealItem_total(item: IMealItem, data: INutritionData): INutritionTotal {
  if (item.kind === "custom") {
    const total = Nutrients_total(item.nutrients);
    return { ...total, unknown: [...new Set([...total.unknown, ...(item.unknown ?? [])])] };
  }
  if (item.kind === "recipe") {
    const base = data.recipes[item.id];
    if (base == null) {
      return Nutrients_total({});
    }
    return Recipe_forPortion(Recipe_forLogging(base, data.recipes), { servings: item.servings }, data.foods);
  }
  const food = data.foods[item.id];
  return food == null ? Nutrients_total({}) : Food_forPortion(food, { grams: item.grams, servings: item.servings });
}

export function MealItem_name(item: IMealItem, data: INutritionData): string {
  if (item.kind === "custom") {
    return item.name;
  }
  return (item.kind === "recipe" ? data.recipes[item.id]?.name : data.foods[item.id]?.name) ?? "Deleted item";
}

export function Meal_needsWeight(meal: ISavedMeal): boolean {
  return meal.items.some((item) => item.kind === "food" && item.grams == null && item.servings == null);
}

// The book rounds a usual's total, so its numbers stop counting once an item or a food in it is changed.
export function Meal_override(meal: ISavedMeal, data: INutritionData): INutrients | undefined {
  const original = Seed_meals().find((row) => row.id === meal.id);
  if (meal.override == null || JSON.stringify(original?.override) !== JSON.stringify(meal.override)) {
    return meal.override;
  }
  const foods = new Map(Seed_foods().map((food) => [food.id, food]));
  const sameFoods = meal.items.every(
    (item) =>
      item.kind === "food" &&
      JSON.stringify(foods.get(item.id)?.nutrients) === JSON.stringify(data.foods[item.id]?.nutrients)
  );
  return sameFoods && JSON.stringify(original?.items) === JSON.stringify(meal.items) ? meal.override : undefined;
}

export function Meal_forPortion(meal: ISavedMeal, portion: IPortion, data: INutritionData): INutritionTotal {
  if (Meal_needsWeight(meal)) {
    const items = meal.items.map((item) =>
      item.kind === "food" && item.grams == null && item.servings == null
        ? { ...item, grams: portion.grams ?? 0 }
        : item
    );
    return Nutrients_sum(items.map((item) => MealItem_total(item, data)));
  }
  const override = Meal_override(meal, data);
  const whole =
    override != null ? Nutrients_total(override) : Nutrients_sum(meal.items.map((item) => MealItem_total(item, data)));
  const factor = portion.servings ?? 1;
  return { nutrients: Nutrients_scale(whole.nutrients, factor), unknown: whole.unknown };
}

export function Meal_quickPortion(meal: ISavedMeal): IPortion | undefined {
  if (!Meal_needsWeight(meal)) {
    return meal.defaultPortion?.servings != null ? meal.defaultPortion : { servings: 1 };
  }
  return meal.defaultPortion?.grams != null ? meal.defaultPortion : undefined;
}

export function Meal_containsRice(meal: ISavedMeal, data: INutritionData): boolean {
  return meal.items.some((item) => {
    if (item.kind === "food") {
      return Food_isRice(item.id, data.foods[item.id]);
    }
    return item.kind === "recipe" && data.recipes[item.id] != null && Recipe_containsRice(data.recipes[item.id], data);
  });
}

export function Food_isRice(id: string, food: IFood | undefined): boolean {
  if (id === "rice" || id === "ricecooked") {
    return true;
  }
  return food != null && /\brice\b/i.test(food.name) && !/noodle|vinegar|milk|flour|cake|cracker/i.test(food.name);
}

export function Recipe_containsRice(recipe: IRecipe, data: INutritionData): boolean {
  return recipe.ingredients.some(
    (ingredient) =>
      !ingredient.optional && ingredient.parts.some((part) => Food_isRice(part.foodId, data.foods[part.foodId]))
  );
}

export function Recipe_containsDairy(recipe: IRecipe, foods: Record<string, IFood>): boolean {
  return recipe.ingredients.some((ingredient) => {
    if (ingredient.sharing) {
      return false;
    }
    if (ingredient.parts.length > 0) {
      return ingredient.parts.some((part) => foods[part.foodId] != null && Food_containsDairy(foods[part.foodId]));
    }
    return Food_nameSuggestsDairy(ingredient.name);
  });
}

export function Target_containsDairy(kind: "recipe" | "food" | "meal", id: string, data: INutritionData): boolean {
  if (kind === "food") {
    return data.foods[id] != null && Food_containsDairy(data.foods[id]);
  }
  if (kind === "recipe") {
    return data.recipes[id] != null && Recipe_containsDairy(data.recipes[id], data.foods);
  }
  const items = data.meals[id]?.items ?? [];
  return items.some((item) =>
    item.kind === "custom" ? Food_nameSuggestsDairy(item.name) : Target_containsDairy(item.kind, item.id, data)
  );
}
