import { LocalDay_add, LocalDay_range } from "./localDay";
import { SEED_ROTATION } from "./seed";
import { INutritionData, INutritionWrite, IPlannedMeal } from "./types";

export function Plan_forDay(data: INutritionData, date: string): IPlannedMeal[] {
  const order = new Map(data.settings.sections.map((section, index) => [section.id, index]));
  return Object.values(data.plan)
    .filter((meal) => meal.date === date && data.recipes[meal.recipeId] != null)
    .sort((a, b) => (order.get(a.sectionId) ?? 99) - (order.get(b.sectionId) ?? 99) || a.id.localeCompare(b.id));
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
