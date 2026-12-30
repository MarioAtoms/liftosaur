import { LocalDay_add, LocalDay_range } from "./localDay";
import { Recipe_rootId } from "./recipes";
import { SEED_ROTATION } from "./seed";
import { INutritionData, INutritionWrite, IPlannedMeal } from "./types";

export function Plan_forDay(data: INutritionData, date: string): IPlannedMeal[] {
  const order = new Map(data.settings.sections.map((section, index) => [section.id, index]));
  return Object.values(data.plan)
    .filter((meal) => meal.date === date && data.recipes[meal.recipeId] != null)
    .filter((meal) => data.recipes[meal.recipeId].deletedAt == null)
    .sort((a, b) => (order.get(a.sectionId) ?? 99) - (order.get(b.sectionId) ?? 99) || a.id.localeCompare(b.id));
}

export function Plan_eaten(data: INutritionData, date: string): Set<string> {
  const planned = Plan_forDay(data, date);
  const left = Object.values(data.logs).filter((entry) => entry.date === date && entry.kind === "recipe");
  const eaten = new Set<string>();
  for (const sameSection of [true, false]) {
    for (const meal of planned.filter((row) => !eaten.has(row.id))) {
      const index = left.findIndex(
        (entry) =>
          rootOf(data, entry.refId) === rootOf(data, meal.recipeId) &&
          (!sameSection || entry.sectionId === meal.sectionId)
      );
      if (index >= 0) {
        eaten.add(meal.id);
        left.splice(index, 1);
      }
    }
  }
  return eaten;
}

function rootOf(data: INutritionData, recipeId: string | undefined): string | undefined {
  const recipe = recipeId != null ? data.recipes[recipeId] : undefined;
  return recipe != null ? Recipe_rootId(recipe) : recipeId;
}

export function Plan_addRotation(data: INutritionData, from: string, newId: () => string): INutritionWrite[] {
  return SEED_ROTATION.flatMap((day) => {
    const date = LocalDay_add(from, day.day - 1);
    return day.meals
      .filter((meal) => data.recipes[meal.recipeId] != null && data.recipes[meal.recipeId].deletedAt == null)
      .filter(
        (meal) =>
          !Plan_forDay(data, date).some((row) => row.sectionId === meal.section && row.recipeId === meal.recipeId)
      )
      .map((meal): INutritionWrite => {
        const id = newId();
        const value: IPlannedMeal = { id, date, sectionId: meal.section, recipeId: meal.recipeId, servings: 1 };
        return { store: "plan", key: id, value };
      });
  });
}

export function Plan_clear(data: INutritionData, from: string, to: string): INutritionWrite[] {
  const days = new Set(LocalDay_range(from, to));
  return Object.values(data.plan)
    .filter((meal) => days.has(meal.date))
    .map((meal) => ({ store: "plan", key: meal.id, value: undefined }));
}

export function Plan_grocerySources(
  data: INutritionData,
  from: string,
  to: string,
  people: number
): { recipeId: string; servings: number }[] {
  const servings = new Map<string, number>();
  for (const day of LocalDay_range(from, to)) {
    for (const meal of Plan_forDay(data, day)) {
      servings.set(meal.recipeId, (servings.get(meal.recipeId) ?? 0) + meal.servings * people);
    }
  }
  return [...servings].map(([recipeId, count]) => ({ recipeId, servings: count }));
}
