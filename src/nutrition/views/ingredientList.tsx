import { JSX, useState } from "react";
import { Nutrients_formatWithUnit } from "../nutrients";
import { Draft_add, Draft_addText, Draft_remove, Draft_swap, Draft_update } from "../recipeDraft";
import { Ingredient_displayUnits, Ingredient_total } from "../recipes";
import { IIngredient, IRecipe } from "../types";
import { useNutrition } from "./context";
import { FoodPicker } from "./foodPicker";
import { IconSwapArrows } from "./icons";
import { IngredientSheet } from "./ingredientSheet";
import { SwapSheet } from "./swapSheet";
import { Button, IconButton, Sheet } from "./ui";

export function IngredientList(props: { recipe: IRecipe; onChange: (recipe: IRecipe) => void }): JSX.Element {
  const { newId } = useNutrition();
  const { recipe, onChange } = props;
  const [editing, setEditing] = useState<IIngredient>();
  const [swapping, setSwapping] = useState<IIngredient>();
  const [adding, setAdding] = useState(false);
  return (
    <>
      <ul className="mt-2">
        {recipe.ingredients.map((ingredient) => (
          <IngredientRow
            key={ingredient.id}
            ingredient={ingredient}
            onEdit={() => setEditing(ingredient)}
            onSwap={() => setSwapping(ingredient)}
          />
        ))}
      </ul>
      <div className="mt-2">
        <Button name="ingredient-add" small onClick={() => setAdding(true)}>
          Add an ingredient
        </Button>
      </div>
      {editing != null && (
        <IngredientSheet
          ingredient={editing}
          onSave={(next) => {
            onChange(Draft_update(recipe, editing.id, () => next));
            setEditing(undefined);
          }}
          onRemove={() => {
            onChange(Draft_remove(recipe, editing.id));
            setEditing(undefined);
          }}
          onSwap={() => {
            setSwapping(editing);
            setEditing(undefined);
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
      {swapping != null && (
        <SwapSheet
          recipe={recipe}
          ingredient={swapping}
          onSwap={(food, portion) => {
            onChange(Draft_swap(recipe, swapping.id, food, portion));
            setSwapping(undefined);
          }}
          onClose={() => setSwapping(undefined)}
        />
      )}
      {adding && (
        <Sheet title="Add an ingredient" name="ingredient-add-sheet" onClose={() => setAdding(false)}>
          <FoodPicker
            action="Add"
            onPick={(food, portion) => {
              onChange(Draft_add(recipe, newId(), food, portion));
              setAdding(false);
            }}
            onText={(text) => {
              onChange(Draft_addText(recipe, newId(), text));
              setAdding(false);
            }}
          />
        </Sheet>
      )}
    </>
  );
}

function IngredientRow(props: { ingredient: IIngredient; onEdit: () => void; onSwap: () => void }): JSX.Element {
  const { data } = useNutrition();
  const { ingredient } = props;
  const total = Ingredient_total(ingredient, data.foods);
  const counted = ingredient.parts.length > 0 || ingredient.nutrients != null;
  const detail = ingredient.sharing
    ? "For sharing, not counted"
    : counted
      ? `${Nutrients_formatWithUnit(total, "protein")} protein · ${Nutrients_formatWithUnit(total, "calories")}`
      : "Not counted";
  return (
    <li className="flex items-center border-b border-border-neutral">
      <button
        type="button"
        data-testid={`ingredient-${ingredient.id}`}
        onClick={props.onEdit}
        className="min-h-14 min-w-0 flex-1 py-2 text-left"
      >
        <span className="block text-base">{Ingredient_displayUnits(ingredient, data.foods, data.settings.units)}</span>
        <span className="block text-xs text-text-secondary">
          {ingredient.originalText != null ? `was ${ingredient.originalText} · ` : ""}
          {detail}
        </span>
      </button>
      <IconButton
        name={`swap-${ingredient.id}`}
        label={`Swap ${ingredient.name}`}
        onClick={props.onSwap}
        className="text-text-purple"
      >
        <IconSwapArrows size={20} />
      </IconButton>
    </li>
  );
}
