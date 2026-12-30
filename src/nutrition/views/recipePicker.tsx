import { JSX, useDeferredValue, useState } from "react";
import { EMPTY_RECIPE_FILTER, Search_recipes } from "../foodSearch";
import { Recipe_forLogging, Recipe_perServing } from "../recipes";
import { useNutrition } from "./context";
import { MacroLine } from "./macros";
import { Field, Stack } from "./ui";

export function RecipePicker(props: { onPick: (id: string) => void; picked?: Set<string> }): JSX.Element {
  const { data } = useNutrition();
  const [query, setQuery] = useState("");
  const search = useDeferredValue(query);
  const recipes = Search_recipes(data, { ...EMPTY_RECIPE_FILTER, query: search }, data.settings.recipeSort);
  return (
    <Stack>
      <Field
        label="Search recipes"
        hideLabel
        name="recipe-picker-search"
        type="search"
        placeholder="Search recipes"
        value={query}
        onText={setQuery}
      />
      <ul>
        {recipes.map((recipe) => (
          <li key={recipe.id}>
            <button
              type="button"
              data-testid={`pick-recipe-${recipe.id}`}
              aria-pressed={props.picked?.has(recipe.id)}
              onClick={() => props.onPick(recipe.id)}
              className="flex min-h-14 w-full items-center gap-2 border-b border-border-neutral py-2 text-left"
            >
              <span className="min-w-0 flex-1">
                <span className="block text-base">{recipe.name}</span>
                <MacroLine total={Recipe_perServing(Recipe_forLogging(recipe, data.recipes), data.foods)} />
              </span>
              {props.picked?.has(recipe.id) && <span className="text-sm font-semibold text-text-purple">Added</span>}
            </button>
          </li>
        ))}
      </ul>
    </Stack>
  );
}
