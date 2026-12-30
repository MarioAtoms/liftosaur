import { JSX, useRef, useState } from "react";
import { Amount_format, Amount_parse } from "../amounts";
import { NutrientForm_read, NutrientForm_text } from "../nutrientForm";
import { Recipe_calculatedPerServing, Recipe_empty, Recipe_validate } from "../recipes";
import { IRecipe } from "../types";
import { useNutrition } from "./context";
import { Photo_read } from "./files";
import { IngredientList } from "./ingredientList";
import { NutrientGrid } from "./macros";
import { NutrientFields } from "./nutrientFields";
import { Button, Chip, Field, Heading, Notice, NumberField, Row, Stack, TextArea, Toggle } from "./ui";
import { useUnsaved } from "./unsaved";

const MEAL_TYPES = ["breakfast", "lunch", "dinner", "snack"];

export function RecipeEditScreen(props: { id?: string; draft?: IRecipe }): JSX.Element {
  const { data, save, replace, newId } = useNutrition();
  const existing = props.id != null ? data.recipes[props.id] : undefined;
  const [recipe, setRecipe] = useState<IRecipe>(() => existing ?? props.draft ?? Recipe_empty(newId(), Date.now()));
  const [text, setText] = useState({
    servings: Amount_format(recipe.servings),
    steps: recipe.steps.join("\n"),
    tags: recipe.tags.join(", "),
    minutes: recipe.timeMinutes > 0 ? String(recipe.timeMinutes) : "",
    cooked: recipe.cookedGrams != null ? String(recipe.cookedGrams) : "",
  });
  const [form, setForm] = useState(() => NutrientForm_text(recipe.override ?? {}));
  const [error, setError] = useState<string>();
  const change = (next: Partial<IRecipe>): void => setRecipe({ ...recipe, ...next });
  const cookedGrams = Amount_parse(text.cooked) || undefined;
  const changeIngredients = (next: IRecipe): void => {
    setText({ ...text, cooked: next.cookedGrams != null ? text.cooked : "" });
    setRecipe(next);
  };
  const manual = recipe.override != null;
  const snapshot = JSON.stringify([recipe, text, form]);
  const [start] = useState(snapshot);
  const saved = useUnsaved(props.draft != null || snapshot !== start);
  const submit = async (): Promise<void> => {
    const minutes = Amount_parse(text.minutes) ?? 0;
    const next: IRecipe = {
      ...recipe,
      name: recipe.name.trim(),
      servings: Amount_parse(text.servings) ?? 0,
      steps: text.steps
        .split("\n")
        .map((step) => step.trim())
        .filter((step) => step !== ""),
      tags: text.tags
        .split(",")
        .map((tag) => tag.trim().toLowerCase())
        .filter((tag) => tag !== ""),
      timeMinutes: minutes,
      cookedGrams,
      time: recipe.time !== "" ? recipe.time : minutes > 0 ? `${minutes} min` : "",
      override: manual ? NutrientForm_read(form, recipe.override) : undefined,
      updatedAt: Date.now(),
    };
    const problem = Recipe_validate(next);
    setError(problem);
    if (problem == null && (await save([{ store: "recipes", key: next.id, value: next }], `Saved ${next.name}`))) {
      saved();
      replace({ name: "recipe", id: next.id });
    }
  };
  const batch: IRecipe = { ...recipe, servings: Amount_parse(text.servings) ?? recipe.servings };
  return (
    <div className="pb-8" data-testid="recipe-editor">
      <Stack>
        <Field label="Name" name="edit-name" value={recipe.name} onText={(name) => change({ name })} />
        <PhotoField photo={recipe.photo} onChange={(photo) => change({ photo })} />
        <Row>
          <NumberField
            label="Servings"
            name="edit-servings"
            value={text.servings}
            onText={(servings) => setText({ ...text, servings })}
          />
          <NumberField
            label="Minutes"
            name="edit-minutes"
            value={text.minutes}
            onText={(minutes) => {
              setText({ ...text, minutes });
              change({ time: "" });
            }}
          />
          <Field label="Cuisine" name="edit-cuisine" value={recipe.cuisine} onText={(cuisine) => change({ cuisine })} />
        </Row>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Meal types">
          {MEAL_TYPES.map((type) => {
            const selected = recipe.mealTypes.includes(type);
            const mealTypes = selected ? recipe.mealTypes.filter((row) => row !== type) : [...recipe.mealTypes, type];
            return (
              <Chip key={type} name={`edit-type-${type}`} selected={selected} onClick={() => change({ mealTypes })}>
                {type[0].toUpperCase() + type.slice(1)}
              </Chip>
            );
          })}
        </div>
      </Stack>
      <Heading>Ingredients</Heading>
      <IngredientList recipe={{ ...recipe, cookedGrams }} onChange={changeIngredients} />
      <div className="mt-3">
        <NumberField
          label="Weight of the whole cooked batch in grams (optional)"
          name="edit-cooked"
          value={text.cooked}
          hint="Lets you log a bowl by its cooked weight. Weigh the batch again when the ingredients change."
          onText={(cooked) => setText({ ...text, cooked })}
        />
      </div>
      <Heading>Nutrition per serving</Heading>
      <Toggle
        name="edit-override"
        label="Set the numbers by hand"
        hint="Turn this off to go back to the calculated numbers"
        checked={manual}
        onChange={(on) => {
          const { nutrients } = Recipe_calculatedPerServing(batch, data.foods);
          setForm(NutrientForm_text(on ? nutrients : {}));
          change({ override: on ? nutrients : undefined });
        }}
      />
      <div className="mt-3">
        {manual ? (
          <NutrientFields value={form} onChange={setForm} />
        ) : (
          <NutrientGrid total={Recipe_calculatedPerServing(batch, data.foods)} />
        )}
      </div>
      <Heading>Steps and notes</Heading>
      <Stack>
        <TextArea
          label="Steps, one per line"
          name="edit-steps"
          rows={6}
          value={text.steps}
          onText={(steps) => setText({ ...text, steps })}
        />
        <TextArea label="Notes" name="edit-notes" value={recipe.notes} onText={(notes) => change({ notes })} />
        <Field
          label="Tags, with commas between them"
          name="edit-tags"
          value={text.tags}
          onText={(tags) => setText({ ...text, tags })}
        />
        <Field
          label="Source link (optional)"
          name="edit-source"
          type="url"
          value={recipe.source?.url ?? ""}
          onText={(url) =>
            change({
              source: url === "" ? undefined : { ...recipe.source, title: recipe.source?.title ?? "Link", url },
            })
          }
        />
        {error != null && <Notice tone="error">{error}</Notice>}
        <Button name="edit-save" kind="primary" wide onClick={submit}>
          Save recipe
        </Button>
      </Stack>
    </div>
  );
}

function PhotoField(props: { photo?: string; onChange: (photo: string | undefined) => void }): JSX.Element {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>();
  const read = async (file: File | undefined): Promise<void> => {
    if (file == null) {
      return;
    }
    try {
      props.onChange(await Photo_read(file));
      setError(undefined);
    } catch {
      setError("This picture couldn't be opened. Try a JPEG or PNG.");
    }
  };
  return (
    <div>
      {props.photo != null && <img src={props.photo} alt="" className="mb-2 h-40 w-full rounded-lg object-cover" />}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label="Recipe photo"
        onChange={(event) => read(event.target.files?.[0])}
      />
      <div className="flex gap-2">
        <Button name="edit-photo" small onClick={() => input.current?.click()}>
          {props.photo != null ? "Change photo" : "Add a photo"}
        </Button>
        {props.photo != null && (
          <Button name="edit-photo-remove" small onClick={() => props.onChange(undefined)}>
            Remove photo
          </Button>
        )}
      </div>
      <p className="mt-1 text-xs text-text-secondary">Photos stay on this device and in your backup files.</p>
      {error != null && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
