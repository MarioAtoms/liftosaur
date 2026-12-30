import { Food_containsDairy, Recipe_containsDairy } from "./foods";
import { Recipe_forLogging, Recipe_isListed, Recipe_perServing, Recipe_versions } from "./recipes";
import { IFood, INutritionData, IRecipe, IRecipeFilter, IRecipeSort, ISavedMeal } from "./types";

export function Search_normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9%]+/g, " ")
    .trim();
}

export function Search_words(query: string): string[] {
  return Search_normalize(query)
    .split(" ")
    .filter((word) => word !== "");
}

export function Search_score(text: string, words: string[]): number {
  if (words.length === 0) {
    return 1;
  }
  const haystack = ` ${Search_normalize(text)}`;
  let score = 0;
  for (const word of words) {
    const index = haystack.indexOf(word);
    if (index < 0) {
      return 0;
    }
    score += haystack.includes(` ${word}`) ? 3 : 1;
    if (index === 1) {
      score += 3;
    }
  }
  return score + 10 / (10 + haystack.length);
}

export function Search_foods(
  foods: IFood[],
  query: string,
  options: { dairyFreeFirst: boolean; limit: number }
): IFood[] {
  const words = Search_words(query);
  return foods
    .filter((food) => food.deletedAt == null)
    .map((food) => ({
      food,
      score: food.barcode === query.trim() ? 100 : Search_score(`${food.name} ${food.brand ?? ""}`, words),
    }))
    .filter((row) => row.score > 0)
    .sort((a, b) => {
      if (options.dairyFreeFirst) {
        const dairy = Number(Food_containsDairy(a.food)) - Number(Food_containsDairy(b.food));
        if (dairy !== 0) {
          return dairy;
        }
      }
      const favorite = Number(b.food.favorite ?? false) - Number(a.food.favorite ?? false);
      return favorite || b.score - a.score || a.food.name.localeCompare(b.food.name);
    })
    .slice(0, options.limit)
    .map((row) => row.food);
}

export function Search_meals(meals: ISavedMeal[], query: string): ISavedMeal[] {
  const words = Search_words(query);
  return meals.filter((meal) => meal.deletedAt == null && Search_score(meal.name, words) > 0).sort(Meal_compare);
}

export function Meal_compare(a: ISavedMeal, b: ISavedMeal): number {
  const pinned = Number(b.pinned ?? false) - Number(a.pinned ?? false);
  return pinned || (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name);
}

export const EMPTY_RECIPE_FILTER: IRecipeFilter = { query: "", tags: [], favoritesOnly: false, archived: false };

function recipeText(recipe: IRecipe): string {
  const ingredients = recipe.ingredients.map((ingredient) => ingredient.name).join(" ");
  return [
    recipe.name,
    recipe.cuisine,
    recipe.tags.join(" "),
    recipe.notes,
    recipe.sharingNotes ?? "",
    ingredients,
  ].join(" ");
}

export function Search_recipes(
  data: INutritionData,
  filter: IRecipeFilter,
  sort: IRecipeSort,
  recentIds: string[] = []
): IRecipe[] {
  const words = Search_words(filter.query);
  const rows = Object.values(data.recipes)
    .filter((recipe) => recipe.deletedAt == null && Recipe_isListed(recipe, data.recipes))
    .filter((recipe) => (recipe.archived ?? false) === filter.archived)
    .filter((recipe) => !filter.favoritesOnly || recipe.favorite === true)
    .filter((recipe) => filter.mealType == null || recipe.mealTypes.includes(filter.mealType))
    .filter((recipe) => filter.cuisine == null || recipe.cuisine === filter.cuisine)
    .filter((recipe) => filter.tags.every((tag) => recipe.tags.includes(tag)))
    .filter((recipe) => filter.maxMinutes == null || recipe.timeMinutes <= filter.maxMinutes)
    .map((recipe) => ({
      recipe,
      total: Recipe_perServing(Recipe_forLogging(recipe, data.recipes), data.foods).nutrients,
      nameScore: Search_score(recipe.name, words),
      score: Math.max(
        Search_score(recipeText(recipe), words),
        ...Recipe_versions(recipe, data.recipes).map((version) => Search_score(version.versionName ?? "", words))
      ),
      dairy: data.settings.dairyFreeFirst && Recipe_containsDairy(recipe, data.foods),
    }))
    .filter((row) => row.score > 0)
    .filter((row) => filter.minProtein == null || (row.total.protein ?? 0) >= filter.minProtein)
    .filter((row) => filter.maxCalories == null || (row.total.calories ?? Infinity) <= filter.maxCalories);
  const recentRank = new Map(recentIds.map((id, index) => [id, index]));
  rows.sort((a, b) => {
    if (a.dairy !== b.dairy) {
      return a.dairy ? 1 : -1;
    }
    if (words.length > 0 && a.nameScore > 0 !== b.nameScore > 0) {
      return a.nameScore > 0 ? -1 : 1;
    }
    const byName = a.recipe.name.localeCompare(b.recipe.name);
    switch (sort) {
      case "protein":
        return (b.total.protein ?? 0) - (a.total.protein ?? 0) || byName;
      case "calories":
        return (a.total.calories ?? Infinity) - (b.total.calories ?? Infinity) || byName;
      case "time":
        return a.recipe.timeMinutes - b.recipe.timeMinutes || byName;
      case "favorites":
        return Number(b.recipe.favorite ?? false) - Number(a.recipe.favorite ?? false) || byName;
      case "recent":
        return (recentRank.get(a.recipe.id) ?? Infinity) === (recentRank.get(b.recipe.id) ?? Infinity)
          ? byName
          : (recentRank.get(a.recipe.id) ?? Infinity) - (recentRank.get(b.recipe.id) ?? Infinity);
      default:
        return byName;
    }
  });
  return rows.map((row) => row.recipe);
}

export function Search_recipeFacets(data: INutritionData): { cuisines: string[]; tags: string[]; mealTypes: string[] } {
  const cuisines = new Set<string>();
  const tags = new Set<string>();
  const mealTypes = new Set<string>();
  for (const recipe of Object.values(data.recipes)) {
    if (recipe.deletedAt != null) {
      continue;
    }
    if (recipe.cuisine) {
      cuisines.add(recipe.cuisine);
    }
    recipe.tags.forEach((tag) => tags.add(tag));
    recipe.mealTypes.forEach((type) => mealTypes.add(type));
  }
  return { cuisines: [...cuisines].sort(), tags: [...tags].sort(), mealTypes: [...mealTypes] };
}
