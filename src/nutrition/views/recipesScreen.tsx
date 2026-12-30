import { JSX, useDeferredValue, useState } from "react";
import { EMPTY_RECIPE_FILTER, Search_recipeFacets, Search_recipes } from "../foodSearch";
import { Diary_recent } from "../diary";
import { Recipe_containsDairy } from "../foods";
import { Recipe_forLogging, Recipe_perServing, Recipe_rootId } from "../recipes";
import { SEED_DISCLAIMER } from "../seed";
import { IRecipe, IRecipeFilter, IRecipeSort } from "../types";
import { useNutrition } from "./context";
import { FilterSheet } from "./filterSheet";
import { IconStar } from "./icons";
import { MacroLine } from "./macros";
import { Button, Chip, ChipRow, Empty, Field, IconButton, Select } from "./ui";

export const SORTS: [IRecipeSort, string][] = [
  ["name", "Name"],
  ["protein", "Most protein"],
  ["calories", "Fewest calories"],
  ["time", "Quickest"],
  ["favorites", "Favorites first"],
  ["recent", "Recently eaten"],
];

function activeFilterCount(filter: IRecipeFilter): number {
  const values = [filter.cuisine, filter.minProtein, filter.maxCalories, filter.maxMinutes];
  return values.filter((value) => value != null).length + filter.tags.length + (filter.archived ? 1 : 0);
}

export function RecipesScreen(props: { favorites?: boolean }): JSX.Element {
  const { data, go, saveSettings } = useNutrition();
  const [query, setQuery] = useState("");
  const [local, setLocal] = useState<IRecipeFilter | undefined>(
    props.favorites ? { ...EMPTY_RECIPE_FILTER, favoritesOnly: true } : undefined
  );
  const [showFilters, setShowFilters] = useState(false);
  const filter = local ?? data.settings.recipeFilter;
  const search = useDeferredValue(query);
  const sort = data.settings.recipeSort;
  const recentIds = Diary_recent(data)
    .filter((entry) => entry.kind === "recipe")
    .map((entry) => {
      const recipe = data.recipes[entry.refId!];
      return recipe != null ? Recipe_rootId(recipe) : entry.refId!;
    });
  const recipes = Search_recipes(data, { ...filter, query: search }, sort, recentIds);
  const { mealTypes } = Search_recipeFacets(data);
  const change = (next: Partial<IRecipeFilter>): void => {
    setLocal(undefined);
    saveSettings({ recipeFilter: { ...filter, ...next, query: "" } });
  };
  const count = activeFilterCount(filter);
  return (
    <div className="pb-8">
      <Field
        label="Search recipes"
        hideLabel
        name="recipe-search"
        type="search"
        placeholder="Search name, ingredient, cuisine or tag"
        value={query}
        onText={setQuery}
      />
      <ChipRow label="Filters">
        <Chip
          name="filter-favorites"
          selected={filter.favoritesOnly}
          onClick={() => change({ favoritesOnly: !filter.favoritesOnly })}
        >
          Favorites
        </Chip>
        {mealTypes.map((type) => (
          <Chip
            key={type}
            name={`filter-meal-${type}`}
            selected={filter.mealType === type}
            onClick={() => change({ mealType: filter.mealType === type ? undefined : type })}
          >
            {type[0].toUpperCase() + type.slice(1)}
          </Chip>
        ))}
      </ChipRow>
      {data.settings.savedFilters.length > 0 && (
        <ChipRow label="Saved filters">
          {data.settings.savedFilters.map((saved) => (
            <Chip
              key={saved.id}
              name={`saved-filter-${saved.id}`}
              onClick={() => {
                setLocal(undefined);
                saveSettings({ recipeFilter: saved.filter, recipeSort: saved.sort });
              }}
            >
              {saved.name}
            </Chip>
          ))}
        </ChipRow>
      )}
      <div className="mt-1 flex items-end gap-2">
        <Select
          label="Sort by"
          hideLabel
          name="recipe-sort"
          value={sort}
          options={SORTS}
          onChange={(value) => saveSettings({ recipeSort: value as IRecipeSort })}
        />
        <Button name="open-filters" onClick={() => setShowFilters(true)}>
          {count > 0 ? `Filters (${count})` : "Filters"}
        </Button>
      </div>
      <div className="mt-3 flex items-center justify-between text-sm text-text-secondary">
        <span data-testid="recipe-count">
          {recipes.length} {recipes.length === 1 ? "recipe" : "recipes"}
        </span>
        <button
          type="button"
          data-testid="new-recipe"
          className="min-h-11 font-semibold text-text-purple"
          onClick={() => go({ name: "recipe-edit" })}
        >
          New recipe
        </button>
      </div>
      {recipes.map((recipe) => (
        <RecipeRow key={recipe.id} recipe={recipe} />
      ))}
      {recipes.length === 0 && (
        <Empty>
          {filter.favoritesOnly
            ? "No favorites here yet. Tap a star to add one."
            : "No recipe matches. Clear a filter."}
        </Empty>
      )}
      <p className="mt-6 text-xs text-text-secondary">{SEED_DISCLAIMER}</p>
      {showFilters && <FilterSheet filter={filter} onChange={change} onClose={() => setShowFilters(false)} />}
    </div>
  );
}

function RecipeRow(props: { recipe: IRecipe }): JSX.Element {
  const { data, go, save } = useNutrition();
  const { recipe } = props;
  const used = Recipe_forLogging(recipe, data.recipes);
  const dairy = data.settings.dairyFreeFirst && Recipe_containsDairy(used, data.foods);
  const meta = [recipe.cuisine, recipe.time, used.versionName, dairy ? "contains dairy" : ""].filter(Boolean);
  return (
    <div className="flex items-center gap-2 border-b border-border-neutral">
      <button
        type="button"
        data-testid={`recipe-${recipe.id}`}
        onClick={() => go({ name: "recipe", id: recipe.id })}
        className="flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2 text-left"
      >
        {recipe.photo != null && <img src={recipe.photo} alt="" className="h-12 w-12 rounded-lg object-cover" />}
        <span className="min-w-0 flex-1">
          <span className="block text-base font-semibold">{recipe.name}</span>
          <span className="block truncate text-xs text-text-secondary">{meta.join(" · ")}</span>
          <MacroLine total={Recipe_perServing(used, data.foods)} />
        </span>
      </button>
      <FavoriteButton
        recipe={recipe}
        onToggle={(value) => save([{ store: "recipes", key: recipe.id, value, keepStamp: true }])}
      />
    </div>
  );
}

export function FavoriteButton(props: { recipe: IRecipe; onToggle: (recipe: IRecipe) => void }): JSX.Element {
  const { recipe } = props;
  const favorite = recipe.favorite ?? false;
  return (
    <IconButton
      name={`favorite-${recipe.id}`}
      label={favorite ? `Remove ${recipe.name} from favorites` : `Add ${recipe.name} to favorites`}
      pressed={favorite}
      onClick={() => props.onToggle({ ...recipe, favorite: !favorite })}
      className={favorite ? "text-text-purple" : "text-icon-neutralsubtle"}
    >
      <IconStar filled={favorite} />
    </IconButton>
  );
}
