import { JSX, useState } from "react";
import { Amount_parse } from "../amounts";
import { Meal_compare } from "../foodSearch";
import { GROCERY_DEFAULTS, Grocery_build, IGroceryOptions, IGrocerySource } from "../grocery";
import { LocalDay_add, LocalDay_of } from "../localDay";
import { Plan_grocerySources } from "../mealPlan";
import { useNutrition } from "./context";
import { RecipePicker } from "./recipePicker";
import { Button, Heading, NumberField, Row, Sheet, Stack, Toggle } from "./ui";

interface IPicked {
  key: string;
  name: string;
  source: IGrocerySource;
  text: string;
}

export function GroceryBuilder(props: { onClose: () => void }): JSX.Element {
  const { data, save, notify } = useNutrition();
  const [picked, setPicked] = useState<IPicked[]>([]);
  const [options, setOptions] = useState<IGroceryOptions>(GROCERY_DEFAULTS);
  const [days, setDays] = useState("7");
  const [people, setPeople] = useState("1");
  const today = LocalDay_of(Date.now());
  const toggle = (key: string, name: string, source: IGrocerySource): void => {
    setPicked(
      picked.some((row) => row.key === key)
        ? picked.filter((row) => row.key !== key)
        : [...picked, { key, name, source, text: String(source.servings) }]
    );
  };
  const addPlan = (): void => {
    const count = Math.max(1, Math.round(Amount_parse(days) ?? 7));
    const sources = Plan_grocerySources(data, today, LocalDay_add(today, count - 1), Amount_parse(people) ?? 1);
    if (sources.length === 0) {
      notify("No meals are planned for those days.");
      return;
    }
    const keys = new Set(sources.map((source) => source.recipeId));
    setPicked([
      ...picked.filter((row) => !keys.has(row.key)),
      ...sources.map((source) => ({
        key: source.recipeId,
        name: data.recipes[source.recipeId].name,
        source,
        text: String(source.servings),
      })),
    ]);
  };
  const submit = async (): Promise<void> => {
    const sources = picked
      .map((row) => ({ ...row.source, servings: Amount_parse(row.text) ?? 0 }))
      .filter((source) => source.servings > 0);
    const list = Grocery_build(data, sources, options, data.grocery.current, Date.now());
    if (await save([{ store: "grocery", key: "current", value: list }], "Added to your grocery list")) {
      props.onClose();
    }
  };
  const meals = Object.values(data.meals)
    .filter((meal) => meal.deletedAt == null)
    .sort(Meal_compare);
  return (
    <Sheet title="Add from recipes" name="grocery-builder" onClose={props.onClose}>
      <Stack>
        {picked.map((row) => (
          <Row key={row.key}>
            <span className="min-w-0 flex-1 pb-3">{row.name}</span>
            <div className="w-24">
              <NumberField
                label="Servings"
                name={`build-servings-${row.key}`}
                value={row.text}
                onText={(text) => setPicked(picked.map((item) => (item.key === row.key ? { ...item, text } : item)))}
              />
            </div>
            <Button
              name={`build-remove-${row.key}`}
              kind="quiet"
              label={`Remove ${row.name}`}
              onClick={() => setPicked(picked.filter((item) => item.key !== row.key))}
            >
              ×
            </Button>
          </Row>
        ))}
        {picked.length > 0 && (
          <Button name="build-submit" kind="primary" wide onClick={submit}>
            Add {picked.length} {picked.length === 1 ? "choice" : "choices"} to the list
          </Button>
        )}
        <Toggle
          name="build-optional"
          label="Include optional ingredients"
          checked={options.includeOptional}
          onChange={(includeOptional) => setOptions({ ...options, includeOptional })}
        />
        <Toggle
          name="build-sharing"
          label="Include sharing ingredients"
          checked={options.includeSharing}
          onChange={(includeSharing) => setOptions({ ...options, includeSharing })}
        />
        <Toggle
          name="build-dry-rice"
          label="List cooked rice as dry rice"
          hint="Uses 1 g dry for each 2.8 g cooked"
          checked={options.riceAsDry}
          onChange={(riceAsDry) => setOptions({ ...options, riceAsDry })}
        />
        <Heading>From your meal plan</Heading>
        <Row>
          <NumberField label="Days, from today" name="build-days" value={days} onText={setDays} />
          <NumberField label="People" name="build-people" value={people} onText={setPeople} />
          <Button name="build-plan" onClick={addPlan}>
            Add plan
          </Button>
        </Row>
        <Heading>Usuals</Heading>
        <div className="flex flex-wrap gap-2">
          {meals.map((meal) => (
            <Button
              key={meal.id}
              name={`build-meal-${meal.id}`}
              small
              onClick={() => toggle(meal.id, meal.name, { mealId: meal.id, servings: 1 })}
            >
              {meal.name}
            </Button>
          ))}
        </div>
        <Heading>Recipes</Heading>
        <RecipePicker
          picked={new Set(picked.map((row) => row.key))}
          onPick={(id) => toggle(id, data.recipes[id].name, { recipeId: id, servings: data.recipes[id].servings })}
        />
      </Stack>
    </Sheet>
  );
}
