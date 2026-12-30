import { JSX, useState } from "react";
import { Amount_format, Amount_parse } from "../amounts";
import { Food_containsDairy } from "../foods";
import { Nutrients_formatWithUnit } from "../nutrients";
import { Draft_swap } from "../recipeDraft";
import { Recipe_perServing } from "../recipes";
import { Swap_defaultGrams, Swap_ideas } from "../swaps";
import { IFood, IIngredient, IPortion, IRecipe } from "../types";
import { useNutrition } from "./context";
import { DairyNote } from "./dairyNote";
import { FoodPicker } from "./foodPicker";
import { NutrientGrid } from "./macros";
import { Button, NumberField, Sheet, Stack } from "./ui";

export function SwapSheet(props: {
  recipe: IRecipe;
  ingredient: IIngredient;
  onSwap: (food: IFood, portion: IPortion) => void;
  onClose: () => void;
}): JSX.Element {
  const { data } = useNutrition();
  const { recipe, ingredient } = props;
  const start = Swap_defaultGrams(ingredient);
  const [food, setFood] = useState<IFood>();
  const [text, setText] = useState(start > 0 ? Amount_format(start, "g") : "");
  const ideas = Swap_ideas(ingredient, data.foods);
  const grams = Amount_parse(text);
  const before = Recipe_perServing(recipe, data.foods);
  const ready = food != null && grams != null && grams > 0;
  return (
    <Sheet title={`Swap ${ingredient.name}`} name="swap-sheet" onClose={props.onClose}>
      <Stack>
        <p className="text-sm text-text-secondary">
          Now: {ingredient.text}. The recipe has {Nutrients_formatWithUnit(before, "protein")} protein and{" "}
          {Nutrients_formatWithUnit(before, "calories")} per serving.
        </p>
        {food == null ? (
          <>
            {ideas.map((idea) => (
              <button
                key={idea.foodId}
                type="button"
                data-testid={`swap-idea-${idea.foodId}`}
                onClick={() => setFood(data.foods[idea.foodId])}
                className="min-h-14 border-b border-border-neutral py-2 text-left"
              >
                <span className="block text-base">{data.foods[idea.foodId].name}</span>
                <span className="text-xs text-text-secondary">{idea.reason}</span>
              </button>
            ))}
            <p className="mt-2 text-sm font-semibold">Or pick any food</p>
            <FoodPicker action="Swap" startGrams={start > 0 ? start : undefined} onPick={props.onSwap} />
          </>
        ) : (
          <>
            <p className="font-semibold">{food.name}</p>
            <NumberField
              label="Weight in grams"
              name="swap-grams"
              value={text}
              hint={start > 0 ? `Same weight as before is ${start} g.` : undefined}
              onText={setText}
            />
            {ready && (
              <div>
                <p className="mb-1 text-xs text-text-secondary">Per serving after the swap</p>
                <NutrientGrid
                  total={Recipe_perServing(Draft_swap(recipe, ingredient.id, food, { grams }), data.foods)}
                />
              </div>
            )}
            <DairyNote name={food.name} dairy={Food_containsDairy(food)} />
            <Button
              name="swap-submit"
              kind="primary"
              wide
              disabled={!ready}
              onClick={() => props.onSwap(food, { grams })}
            >
              Swap it
            </Button>
            <Button name="swap-back" kind="quiet" wide onClick={() => setFood(undefined)}>
              Pick another
            </Button>
          </>
        )}
      </Stack>
    </Sheet>
  );
}
