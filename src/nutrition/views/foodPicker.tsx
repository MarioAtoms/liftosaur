import { JSX, useDeferredValue, useState } from "react";
import { Amount_format } from "../amounts";
import { Search_foods } from "../foodSearch";
import { Food_forPortion } from "../foods";
import { PortionText_parse, PortionText_units } from "../portionText";
import { IFood, IPortion } from "../types";
import { useNutrition } from "./context";
import { MacroLine, NutrientGrid } from "./macros";
import { Button, Chip, ChipRow, Field, NumberField, Stack } from "./ui";

function gramsFor(food: IFood, portion: IPortion | undefined): number | undefined {
  if (portion?.grams != null) {
    return portion.grams;
  }
  return portion?.servings != null ? portion.servings * (food.servingGrams ?? 1) : undefined;
}

export function FoodPicker(props: {
  action: string;
  startGrams?: number;
  onPick: (food: IFood, grams: number, portion: IPortion) => void;
  onText?: (text: string) => void;
}): JSX.Element {
  const { data } = useNutrition();
  const [query, setQuery] = useState("");
  const [food, setFood] = useState<IFood>();
  const search = useDeferredValue(query);
  const foods = Search_foods(Object.values(data.foods), search, {
    dairyFreeFirst: data.settings.dairyFreeFirst,
    limit: 25,
  });
  if (food != null) {
    return (
      <FoodAmount
        food={food}
        action={props.action}
        startGrams={props.startGrams}
        onBack={() => setFood(undefined)}
        onPick={(portion) => {
          const grams = gramsFor(food, portion);
          if (grams != null) {
            props.onPick(food, grams, portion);
          }
        }}
      />
    );
  }
  return (
    <Stack>
      <Field
        label="Search foods"
        hideLabel
        name="food-picker-search"
        type="search"
        placeholder="Search foods"
        value={query}
        onText={setQuery}
      />
      <ul>
        {foods.map((row) => (
          <li key={row.id}>
            <button
              type="button"
              data-testid={`pick-food-${row.id}`}
              onClick={() => setFood(row)}
              className="min-h-14 w-full border-b border-border-neutral py-2 text-left"
            >
              <span className="block text-base">{row.name}</span>
              <span className="text-xs text-text-secondary">
                {row.per === "serving" ? "Per serving · " : row.per === "100ml" ? "Per 100 ml · " : "Per 100 g · "}
              </span>
              <MacroLine total={Food_forPortion(row, row.per === "serving" ? { servings: 1 } : { grams: 100 })} />
            </button>
          </li>
        ))}
      </ul>
      {props.onText != null && query.trim() !== "" && (
        <Button name="pick-text" onClick={() => props.onText?.(query)}>
          Add &quot;{query.trim()}&quot; without nutrition
        </Button>
      )}
    </Stack>
  );
}

function FoodAmount(props: {
  food: IFood;
  action: string;
  startGrams?: number;
  onBack: () => void;
  onPick: (portion: IPortion) => void;
}): JSX.Element {
  const { data } = useNutrition();
  const { food, startGrams } = props;
  const units = PortionText_units(data, "food", food.id);
  const useGrams = startGrams != null && units.some((unit) => unit.id === "g");
  const [unit, setUnit] = useState(useGrams ? "g" : units[0].id);
  const [text, setText] = useState(useGrams ? Amount_format(startGrams, "g") : "1");
  const portion = PortionText_parse(text, unit, food);
  return (
    <Stack>
      <button type="button" className="min-h-11 text-left font-semibold text-text-purple" onClick={props.onBack}>
        Choose another food
      </button>
      <p className="font-semibold">{food.name}</p>
      <NumberField label="Amount" name="food-picker-amount" value={text} onText={setText} />
      <ChipRow label="Unit">
        {units.map((row) => (
          <Chip
            key={row.id}
            name={`food-picker-unit-${row.id}`}
            selected={row.id === unit}
            onClick={() => setUnit(row.id)}
          >
            {row.label}
          </Chip>
        ))}
      </ChipRow>
      {portion != null && <NutrientGrid total={Food_forPortion(food, portion)} />}
      <Button
        name="food-picker-submit"
        kind="primary"
        wide
        disabled={portion == null}
        onClick={() => portion != null && props.onPick(portion)}
      >
        {props.action}
      </Button>
    </Stack>
  );
}
