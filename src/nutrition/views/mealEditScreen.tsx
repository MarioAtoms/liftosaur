import { JSX, useState } from "react";
import { Amount_parse, Portion_label } from "../amounts";
import { Diary_entriesFor, Diary_refreshed, Diary_visibleSections } from "../diary";
import {
  MealItem_name,
  MealItem_total,
  Meal_forPortion,
  Meal_needsWeight,
  Meal_override,
  Meal_quickPortion,
} from "../foods";
import { Link_build } from "../links";
import { NutrientForm_read, NutrientForm_text } from "../nutrientForm";
import { Session_base } from "../session";
import { IMealItem, INutritionWrite, ISavedMeal } from "../types";
import { useNutrition } from "./context";
import { Share_text } from "./files";
import { FoodPicker } from "./foodPicker";
import { MacroLine, NutrientGrid } from "./macros";
import { NutrientFields } from "./nutrientFields";
import { RecipePicker } from "./recipePicker";
import { useUnsaved } from "./unsaved";
import { WeightPortions } from "./weightPortions";
import { Button, Empty, Field, Heading, NumberField, Select, Sheet, Stack, Toggle } from "./ui";

function emptyMeal(id: string, order: number): ISavedMeal {
  return { id, name: "", items: [], order, origin: "custom" };
}

export function MealEditScreen(props: { id?: string }): JSX.Element {
  const { data, save, back, notify, newId } = useNutrition();
  const existing = props.id != null ? data.meals[props.id] : undefined;
  const [meal, setMeal] = useState<ISavedMeal>(() => existing ?? emptyMeal(newId(), Object.keys(data.meals).length));
  const [form, setForm] = useState(() => NutrientForm_text(meal.override ?? {}));
  const [adding, setAdding] = useState<"food" | "recipe">();
  const [keys, setKeys] = useState(() => meal.items.map(() => newId()));
  const snapshot = JSON.stringify([meal, form]);
  const [start] = useState(snapshot);
  const saved = useUnsaved(snapshot !== start);
  if (props.id != null && (existing == null || existing.deletedAt != null)) {
    return <Empty>This usual was deleted.</Empty>;
  }
  const change = (next: Partial<ISavedMeal>): void => setMeal({ ...meal, ...next });
  const manual = Meal_override(meal, data) != null;
  const typed = Meal_override({ ...meal, items: [] }, data) != null;
  const weighed = Meal_needsWeight(meal);
  const ready: ISavedMeal = {
    ...meal,
    name: meal.name.trim(),
    override: manual ? meal.override : undefined,
  };
  const portion = Meal_quickPortion(ready);
  const write = async (value: ISavedMeal, text: string): Promise<void> => {
    if (await save([{ store: "meals", key: meal.id, value: { ...value, updatedAt: Date.now() } }], text)) {
      saved();
      back();
    }
  };
  const add = (item: IMealItem): void => {
    setKeys([...keys, newId()]);
    change({ items: [...meal.items, item] });
    setAdding(undefined);
  };
  const past = Diary_entriesFor(data, "meal", meal.id);
  const updatePast = (): void => {
    const writes = past.flatMap((entry): INutritionWrite[] => {
      const value = Diary_refreshed(entry, data);
      return value != null ? [{ store: "logs", key: entry.id, value }] : [];
    });
    save(writes, `Updated ${writes.length} past entries`);
  };
  const link = Link_build(Session_base(), { type: "log", id: meal.id });
  return (
    <div className="pb-8" data-testid="meal-editor">
      <Stack>
        <Field label="Name" name="meal-name" value={meal.name} onText={(name) => change({ name })} />
        <Select
          label="Log it under"
          name="meal-section"
          value={meal.sectionId ?? ""}
          options={[
            ["", "The meal that fits the time"],
            ...Diary_visibleSections(data.settings.sections).map((row): [string, string] => [row.id, row.name]),
          ]}
          onChange={(value) => change({ sectionId: value === "" ? undefined : value })}
        />
        <Field label="Notes" name="meal-notes" value={meal.notes ?? ""} onText={(notes) => change({ notes })} />
      </Stack>
      <Heading>What&apos;s in it</Heading>
      <ul>
        {meal.items.map((item, index) => (
          <ItemRow
            key={keys[index]}
            item={item}
            onChange={(next) => change({ items: meal.items.map((row, i) => (i === index ? next : row)) })}
            onRemove={() => {
              setKeys(keys.filter((_, i) => i !== index));
              change({ items: meal.items.filter((_, i) => i !== index) });
            }}
          />
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <Button name="meal-add-food" small onClick={() => setAdding("food")}>
          Add a food
        </Button>
        <Button name="meal-add-recipe" small onClick={() => setAdding("recipe")}>
          Add a recipe
        </Button>
      </div>
      {weighed && <WeightPortions meal={meal} onChange={change} />}
      {!weighed && (
        <>
          <Heading>Nutrition for the whole meal</Heading>
          <Toggle
            name="meal-override"
            label="Set the numbers by hand"
            hint={typed ? "Changing what's in it doesn't change these numbers." : undefined}
            checked={manual}
            onChange={(on) => {
              const total = Meal_forPortion({ ...meal, override: undefined }, { servings: 1 }, data);
              setForm(NutrientForm_text(on ? total.nutrients : {}));
              change({ override: on ? total.nutrients : undefined });
            }}
          />
          <div className="mt-3">
            {manual ? (
              <NutrientFields
                value={form}
                onChange={(next) => {
                  setForm(next);
                  change({ override: NutrientForm_read(next, meal.override) });
                }}
              />
            ) : (
              portion != null && <NutrientGrid total={Meal_forPortion(ready, portion, data)} />
            )}
          </div>
        </>
      )}
      <div className="mt-6">
        <Stack>
          <Button
            name="meal-save"
            kind="primary"
            wide
            disabled={ready.name === "" || (meal.items.length === 0 && !manual)}
            onClick={() => write(ready, `Saved ${ready.name}`)}
          >
            Save
          </Button>
          {existing != null && (
            <div className="flex flex-wrap gap-2">
              <Button name="meal-link" small onClick={() => Share_text(meal.name, link, notify)}>
                Share log link
              </Button>
              {past.length > 0 && (
                <Button name="meal-update-past" small onClick={updatePast}>
                  Update {past.length} past {past.length === 1 ? "entry" : "entries"}
                </Button>
              )}
              <Button
                name="meal-delete"
                small
                kind="danger"
                onClick={() => write({ ...existing, deletedAt: Date.now() }, `Deleted ${existing.name}`)}
              >
                Delete
              </Button>
            </div>
          )}
        </Stack>
      </div>
      {adding === "food" && (
        <Sheet title="Add a food" name="meal-food-sheet" onClose={() => setAdding(undefined)}>
          <FoodPicker action="Add" onPick={(food, amount) => add({ kind: "food", id: food.id, ...amount })} />
        </Sheet>
      )}
      {adding === "recipe" && (
        <Sheet title="Add a recipe" name="meal-recipe-sheet" onClose={() => setAdding(undefined)}>
          <RecipePicker onPick={(id) => add({ kind: "recipe", id, servings: 1 })} />
        </Sheet>
      )}
    </div>
  );
}

function ItemRow(props: { item: IMealItem; onChange: (item: IMealItem) => void; onRemove: () => void }): JSX.Element {
  const { data } = useNutrition();
  const { item, onChange } = props;
  const weighed = item.kind === "food" && item.grams == null && item.servings == null;
  const grams = item.kind === "food" && item.grams != null;
  const start = item.kind === "custom" ? 1 : item.kind === "food" ? (item.grams ?? item.servings) : item.servings;
  const [text, setText] = useState(start == null ? "" : String(Math.round(start * 100) / 100));
  const update = (value: string): void => {
    setText(value);
    const amount = Amount_parse(value);
    if (amount == null || amount <= 0 || item.kind === "custom") {
      return;
    }
    onChange(grams ? { ...item, grams: amount } : { ...item, servings: amount });
  };
  const amount = item.kind === "custom" ? {} : grams ? { grams: item.grams } : { servings: item.servings };
  return (
    <li className="flex items-end gap-2 border-b border-border-neutral py-2">
      <div className="min-w-0 flex-1">
        <span className="block truncate">{MealItem_name(item, data)}</span>
        {!weighed && <MacroLine total={MealItem_total(item, data)} />}
        {weighed && <span className="text-xs text-text-secondary">You enter the weight when you log it</span>}
        {!weighed && item.kind !== "custom" && (
          <span className="block text-xs text-text-secondary">{Portion_label(amount)}</span>
        )}
      </div>
      {!weighed && item.kind !== "custom" && (
        <div className="w-24">
          <NumberField label={grams ? "Grams" : "Servings"} name="meal-item-amount" value={text} onText={update} />
        </div>
      )}
      <Button
        name="meal-item-remove"
        kind="quiet"
        label={`Remove ${MealItem_name(item, data)}`}
        onClick={props.onRemove}
      >
        ×
      </Button>
    </li>
  );
}
