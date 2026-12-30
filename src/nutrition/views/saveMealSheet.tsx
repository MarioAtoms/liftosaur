import { JSX, useState } from "react";
import { Diary_sum, Diary_toMealItems } from "../diary";
import { ILogEntry, ISavedMeal } from "../types";
import { useNutrition } from "./context";
import { NutrientGrid } from "./macros";
import { Button, Field, Sheet, Stack } from "./ui";

export function SaveMealSheet(props: { name: string; entries: ILogEntry[]; onClose: () => void }): JSX.Element {
  const { data, save, newId } = useNutrition();
  const [name, setName] = useState(props.name);
  const submit = async (): Promise<void> => {
    const meal: ISavedMeal = {
      id: newId(),
      name: name.trim(),
      items: Diary_toMealItems(props.entries, data),
      order: Object.keys(data.meals).length,
      origin: "custom",
      updatedAt: Date.now(),
    };
    if (await save([{ store: "meals", key: meal.id, value: meal }], `Saved ${meal.name} to your usuals`)) {
      props.onClose();
    }
  };
  return (
    <Sheet title="Save as a meal" name="save-meal-sheet" onClose={props.onClose}>
      <Stack>
        <Field label="Meal name" name="save-meal-name" value={name} onText={setName} />
        <ul className="text-sm text-text-secondary">
          {props.entries.map((entry) => (
            <li key={entry.id}>{entry.name}</li>
          ))}
        </ul>
        <NutrientGrid total={Diary_sum(props.entries)} />
        <Button name="save-meal-submit" kind="primary" wide disabled={name.trim() === ""} onClick={submit}>
          Save meal
        </Button>
      </Stack>
    </Sheet>
  );
}
