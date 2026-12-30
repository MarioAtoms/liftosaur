import { Food_containsDairy, Meal_needsWeight, Recipe_containsDairy } from "./foods";
import { Diary_total } from "./diary";
import { Recipe_isListed } from "./recipes";
import { Nutrients_known } from "./nutrients";
import { Target_goal } from "./targets";
import { INutrients, INutritionData, INutritionTotal, IPortion, ITargetKind, ITargets } from "./types";

export interface ISuggestion {
  kind: ITargetKind;
  id: string;
  name: string;
  portion: IPortion;
  total: INutritionTotal;
}

export function Suggestion_list(
  data: INutritionData,
  eaten: INutrients,
  targets: ITargets,
  limit: number = 3
): ISuggestion[] {
  const proteinGoal = Target_goal(targets.protein);
  if (proteinGoal == null) {
    return [];
  }
  const proteinLeft = proteinGoal - (eaten.protein ?? 0);
  if (proteinLeft < 8) {
    return [];
  }
  const calorieLimit = targets.calories?.max ?? targets.calories?.min;
  const caloriesLeft = calorieLimit != null ? calorieLimit - (eaten.calories ?? 0) : Infinity;
  return candidates(data)
    .filter((row) => Nutrients_known(row.total.nutrients.protein) && Nutrients_known(row.total.nutrients.calories))
    .filter((row) => row.total.nutrients.calories! <= caloriesLeft)
    .map((row) => ({ row, score: score(row, proteinLeft) }))
    .sort((a, b) => b.score - a.score || a.row.name.localeCompare(b.row.name))
    .slice(0, limit)
    .map(({ row }) => row);
}

export function Suggestion_highProtein(data: INutritionData, limit: number = 3): ISuggestion[] {
  return candidates(data)
    .filter((row) => (row.total.nutrients.protein ?? 0) >= 15)
    .sort((a, b) => Number(b.kind === "meal") - Number(a.kind === "meal") || density(b) - density(a))
    .slice(0, limit);
}

function density(row: ISuggestion): number {
  return (row.total.nutrients.protein ?? 0) / Math.max(row.total.nutrients.calories ?? 1, 1);
}

function score(row: ISuggestion & { favorite?: boolean }, proteinLeft: number): number {
  const protein = row.total.nutrients.protein ?? 0;
  const closeness = 1 - Math.min(1, Math.abs(proteinLeft - protein) / Math.max(proteinLeft, 1));
  return closeness + density(row) * 2 + (row.favorite ? 0.6 : 0);
}

function candidates(data: INutritionData): (ISuggestion & { favorite?: boolean })[] {
  const skipDairy = data.settings.dairyFreeFirst;
  const recipes = Object.values(data.recipes)
    .filter((recipe) => recipe.deletedAt == null && !recipe.archived && Recipe_isListed(recipe, data.recipes))
    .filter((recipe) => !skipDairy || !Recipe_containsDairy(recipe, data.foods))
    .map((recipe) => {
      const portion = { servings: 1 };
      const total = Diary_total(data, "recipe", recipe.id, portion);
      return { kind: "recipe" as const, id: recipe.id, name: recipe.name, portion, total, favorite: recipe.favorite };
    });
  const meals = Object.values(data.meals)
    .filter((meal) => meal.deletedAt == null && !Meal_needsWeight(meal))
    .filter(
      (meal) =>
        !skipDairy ||
        meal.items.every(
          (item) => item.kind !== "food" || data.foods[item.id] == null || !Food_containsDairy(data.foods[item.id])
        )
    )
    .map((meal) => {
      const portion = { servings: 1 };
      const total = Diary_total(data, "meal", meal.id, portion);
      return { kind: "meal" as const, id: meal.id, name: meal.name, portion, total, favorite: true };
    });
  return [...meals, ...recipes];
}
