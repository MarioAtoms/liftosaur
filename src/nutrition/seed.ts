import seedJson from "./data/recipeSeed.json";
import { INutritionMeta, INutritionWrite, IFood, IRecipe, ISavedMeal } from "./types";

export interface IRotationDay {
  day: number;
  meals: { section: string; recipeId: string }[];
  extra: string;
}

interface ISeed {
  schemaVersion: number;
  title: string;
  disclaimer: string;
  recipes: IRecipe[];
  foods: IFood[];
  meals: ISavedMeal[];
  rotation: IRotationDay[];
}

const seed = seedJson as unknown as ISeed;

export const SEED_DISCLAIMER = seed.disclaimer;
export const SEED_TITLE = seed.title;
export const SEED_ROTATION = seed.rotation;

export function Seed_recipes(): IRecipe[] {
  return seed.recipes.map((recipe) => ({ ...recipe, origin: "seed" as const }));
}

export function Seed_foods(): IFood[] {
  return seed.foods.map((food) => ({ ...food, origin: "seed" as const, dairy: false }));
}

export function Seed_meals(): ISavedMeal[] {
  return seed.meals.map((meal, index) => ({ ...meal, origin: "seed" as const, order: index }));
}

export function Seed_recipe(id: string): IRecipe | undefined {
  return Seed_recipes().find((recipe) => recipe.id === id);
}

export function Seed_meta(value: unknown): INutritionMeta {
  const meta = (value ?? {}) as Partial<INutritionMeta>;
  return {
    seededRecipes: meta.seededRecipes ?? [],
    seededFoods: meta.seededFoods ?? [],
    seededMeals: meta.seededMeals ?? [],
  };
}

export function Seed_writes(value: unknown): INutritionWrite[] {
  const meta = Seed_meta(value);
  const recipes = Seed_recipes().filter((recipe) => !meta.seededRecipes.includes(recipe.id));
  const foods = Seed_foods().filter((food) => !meta.seededFoods.includes(food.id));
  const meals = Seed_meals().filter((meal) => !meta.seededMeals.includes(meal.id));
  if (recipes.length + foods.length + meals.length === 0) {
    return [];
  }
  const next: INutritionMeta = {
    seededRecipes: [...meta.seededRecipes, ...recipes.map((recipe) => recipe.id)],
    seededFoods: [...meta.seededFoods, ...foods.map((food) => food.id)],
    seededMeals: [...meta.seededMeals, ...meals.map((meal) => meal.id)],
  };
  return [
    ...recipes.map((recipe): INutritionWrite => ({ store: "recipes", key: recipe.id, value: recipe })),
    ...foods.map((food): INutritionWrite => ({ store: "foods", key: food.id, value: food })),
    ...meals.map((meal): INutritionWrite => ({ store: "meals", key: meal.id, value: meal })),
    { store: "meta", key: "meta", value: next },
  ];
}
