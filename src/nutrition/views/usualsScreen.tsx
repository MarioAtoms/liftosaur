import type { JSX } from "react";
import { Portion_label } from "../amounts";
import { Meal_compare } from "../foodSearch";
import { Meal_forPortion, Meal_quickPortion } from "../foods";
import { ISavedMeal } from "../types";
import { useNutrition } from "./context";
import { MacroLine } from "./macros";
import { Button, Empty, IconButton } from "./ui";

export function UsualsScreen(): JSX.Element {
  const { data, go, save } = useNutrition();
  const meals = Object.values(data.meals)
    .filter((meal) => meal.deletedAt == null)
    .sort(Meal_compare);
  const move = (index: number, step: number): void => {
    const next = [...meals];
    const [row] = next.splice(index, 1);
    next.splice(index + step, 0, row);
    save(next.map((meal, order) => ({ store: "meals", key: meal.id, value: { ...meal, order } })));
  };
  return (
    <div className="pb-8">
      <p className="mb-3 text-sm text-text-secondary">
        Usuals are meals you log with one tap. The first eight show on Today, pinned ones first.
      </p>
      <Button name="usual-new" onClick={() => go({ name: "meal-edit" })}>
        New usual
      </Button>
      <ul className="mt-3">
        {meals.map((meal, index) => (
          <UsualRow
            key={meal.id}
            meal={meal}
            canUp={index > 0 && Boolean(meals[index - 1].pinned) === Boolean(meal.pinned)}
            canDown={index < meals.length - 1 && Boolean(meals[index + 1].pinned) === Boolean(meal.pinned)}
            onMove={(step) => move(index, step)}
          />
        ))}
      </ul>
      {meals.length === 0 && <Empty>No usuals yet. Save a meal from Today, or make one here.</Empty>}
    </div>
  );
}

function UsualRow(props: {
  meal: ISavedMeal;
  canUp: boolean;
  canDown: boolean;
  onMove: (step: number) => void;
}): JSX.Element {
  const { data, go, save } = useNutrition();
  const { meal } = props;
  const portion = Meal_quickPortion(meal);
  const pin = (): void => {
    const value = { ...meal, pinned: !meal.pinned, updatedAt: Date.now() };
    save([{ store: "meals", key: meal.id, value }], meal.pinned ? `Unpinned ${meal.name}` : `Pinned ${meal.name}`);
  };
  return (
    <li className="border-b border-border-neutral py-2" data-testid={`usual-row-${meal.id}`}>
      <button
        type="button"
        onClick={() => go({ name: "meal-edit", id: meal.id })}
        className="min-h-12 w-full text-left"
      >
        <span className="block text-base font-semibold">{meal.name}</span>
        {portion != null ? (
          <>
            <span className="text-xs text-text-secondary">{Portion_label(portion)} · </span>
            <MacroLine total={Meal_forPortion(meal, portion, data)} />
          </>
        ) : (
          <span className="text-xs text-text-secondary">Asks for the weight the first time</span>
        )}
      </button>
      <div className="flex items-center gap-1">
        <Button name={`usual-pin-${meal.id}`} small onClick={pin}>
          {meal.pinned ? "Unpin" : "Pin"}
        </Button>
        {props.canUp && (
          <IconButton name={`usual-up-${meal.id}`} label={`Move ${meal.name} up`} onClick={() => props.onMove(-1)}>
            ↑
          </IconButton>
        )}
        {props.canDown && (
          <IconButton name={`usual-down-${meal.id}`} label={`Move ${meal.name} down`} onClick={() => props.onMove(1)}>
            ↓
          </IconButton>
        )}
      </div>
    </li>
  );
}
