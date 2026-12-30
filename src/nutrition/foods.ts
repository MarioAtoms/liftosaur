import { Nutrients_scale, Nutrients_sum, Nutrients_total } from "./nutrients";
import { IFood, IMealItem, INutritionData, INutritionTotal, IPortion, IRecipe, ISavedMeal } from "./types";
import { Recipe_forPortion } from "./recipes";

const PLANT_WORDS =
  /\b(soy|soya|oat|almond|coconut|rice|cashew|hemp|pea|vegan|plant|dairy[- ]free|non[- ]dairy|peanut|nut|sunflower|cocoa|shea|apple|body)\b/i;
const DAIRY_WORDS =
  /\b(milk|cheese|cheddar|mozzarella|parmesan|feta|cotija|queso|ricotta|yogh?urt|butter|ghee|cream|whey|casein|kefir|half[- ]and[- ]half|custard|tzatziki|paneer|lactose[- ]free)\b/i;

export function Food_containsDairy(food: IFood): boolean {
  return food.dairy ?? Food_nameSuggestsDairy(`${food.name} ${food.brand ?? ""}`);
}

const PLANT_ONLY_PART =
  /^(soy|oat|almond|coconut|rice|cashew|hemp|pea|vegan|plant[- ]based|dairy[- ]free|non[- ]?dairy)$/i;

export function Food_nameSuggestsDairy(name: string): boolean {
  const parts = name.split(/[,;()]|\bwith\b|\band\b/i).map((part) => part.trim());
  if (parts.some((part) => PLANT_ONLY_PART.test(part))) {
    return false;
  }
  return parts.some((part) => DAIRY_WORDS.test(part) && !PLANT_WORDS.test(part));
}

export function Food_servingLabel(food: IFood): string {
  return food.servingLabel ?? "serving";
}

export function Food_baseAmount(food: IFood): number {
  return food.per === "serving" ? 1 : 100;
}

export function Food_forPortion(food: IFood, portion: IPortion): INutritionTotal {
  return Nutrients_total(Nutrients_scale(food.nutrients, foodFactor(food, portion)));
}

function foodFactor(food: IFood, portion: IPortion): number {
  if (food.per === "serving") {
    if (portion.servings != null) {
      return portion.servings;
    }
    return food.servingGrams ? (portion.grams ?? 0) / food.servingGrams : 0;
  }
  if (portion.grams != null) {
    return portion.grams / 100;
  }
  const grams = food.servingGrams ?? food.portions?.[0]?.grams ?? 100;
  return ((portion.servings ?? 1) * grams) / 100;
}

export function Food_defaultPortion(food: IFood): IPortion {
  if (food.per === "serving") {
    return { servings: 1 };
  }
  return { grams: food.servingGrams ?? food.portions?.[0]?.grams ?? 100 };
}

export function MealItem_total(item: IMealItem, data: INutritionData): INutritionTotal {
  if (item.kind === "custom") {
    return Nutrients_total(item.nutrients);
  }
  if (item.kind === "recipe") {
    const recipe = data.recipes[item.id];
    return recipe == null ? Nutrients_total({}) : Recipe_forPortion(recipe, { servings: item.servings }, data.foods);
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

export function Meal_forPortion(meal: ISavedMeal, portion: IPortion, data: INutritionData): INutritionTotal {
  if (Meal_needsWeight(meal)) {
    const items = meal.items.map((item) =>
      item.kind === "food" && item.grams == null && item.servings == null
        ? { ...item, grams: portion.grams ?? 0 }
        : item
    );
    return Nutrients_sum(items.map((item) => MealItem_total(item, data)));
  }
  const whole =
    meal.override != null
      ? Nutrients_total(meal.override)
      : Nutrients_sum(meal.items.map((item) => MealItem_total(item, data)));
  const factor = portion.servings ?? 1;
  return { nutrients: Nutrients_scale(whole.nutrients, factor), unknown: whole.unknown };
}

export function Meal_quickPortion(meal: ISavedMeal): IPortion | undefined {
  if (!Meal_needsWeight(meal)) {
    return meal.defaultPortion ?? { servings: 1 };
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
