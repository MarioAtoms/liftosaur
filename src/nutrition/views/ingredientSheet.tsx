import { JSX, useState } from "react";
import { Amount_format, Amount_parse, Amount_unitLabel } from "../amounts";
import { INutrientForm, NutrientForm_read, NutrientForm_text } from "../nutrientForm";
import { Draft_convert, Draft_rename, Draft_units } from "../recipeDraft";
import { Ingredient_setAmount, Ingredient_total } from "../recipes";
import { IIngredient } from "../types";
import { useNutrition } from "./context";
import { NutrientGrid } from "./macros";
import { NutrientFields } from "./nutrientFields";
import { Button, Field, NumberField, Row, Select, Sheet, Stack, Toggle } from "./ui";

export function IngredientSheet(props: {
  ingredient: IIngredient;
  onSave: (ingredient: IIngredient) => void;
  onRemove: () => void;
  onSwap: () => void;
  onClose: () => void;
}): JSX.Element {
  const { data } = useNutrition();
  const [draft, setDraft] = useState(props.ingredient);
  const [text, setText] = useState(draft.amount == null ? "" : Amount_format(draft.amount, draft.unit));
  const [form, setForm] = useState(() => NutrientForm_text(props.ingredient.nutrients ?? {}));
  const units = Draft_units(draft, data.foods);
  const amount = Amount_parse(text);
  const changeAmount = (value: string): void => {
    setText(value);
    const parsed = Amount_parse(value);
    if (parsed != null && parsed > 0) {
      setDraft(Ingredient_setAmount(draft, parsed, draft.unit ?? units[0] ?? "item", data.foods));
    }
  };
  const changeNutrients = (next: INutrientForm): void => {
    setForm(next);
    setDraft({ ...draft, nutrients: NutrientForm_read(next, props.ingredient.nutrients) });
  };
  const changeUnit = (unit: string): void => {
    const next = Draft_convert(draft, unit, data.foods);
    setDraft(next);
    setText(next.amount == null ? "" : Amount_format(next.amount, next.unit));
  };
  return (
    <Sheet title="Edit ingredient" name="ingredient-sheet" onClose={props.onClose}>
      <Stack>
        <Field
          label="Name"
          name="ingredient-name"
          value={draft.name}
          onText={(name) => setDraft(Draft_rename(draft, name))}
        />
        {(draft.amount != null || units.length > 0) && (
          <Row>
            <NumberField label="Amount" name="ingredient-amount" value={text} onText={changeAmount} />
            {units.length > 1 ? (
              <Select
                label="Unit"
                name="ingredient-unit"
                value={draft.unit ?? units[0]}
                options={units.map((unit) => [unit, Amount_unitLabel(unit, 1) || "whole"])}
                onChange={changeUnit}
              />
            ) : (
              <span className="pb-3">{Amount_unitLabel(draft.unit, amount ?? 1)}</span>
            )}
          </Row>
        )}
        <Select
          label="Grocery department"
          name="ingredient-department"
          value={draft.department}
          options={[...new Set([...data.settings.departments, draft.department])].map((name) => [name, name])}
          onChange={(department) => setDraft({ ...draft, department })}
        />
        <Toggle
          name="ingredient-optional"
          label="Optional"
          checked={draft.optional ?? false}
          onChange={(optional) => setDraft({ ...draft, optional })}
        />
        <Toggle
          name="ingredient-sharing"
          label="Only for sharing"
          hint="Left out of the nutrition totals"
          checked={draft.sharing ?? false}
          onChange={(sharing) => setDraft({ ...draft, sharing })}
        />
        {draft.parts.length === 0 ? (
          <>
            <p className="text-sm text-text-secondary">Nutrition for this amount, if you know it</p>
            <NutrientFields value={form} onChange={changeNutrients} />
          </>
        ) : (
          <NutrientGrid total={Ingredient_total(draft, data.foods)} />
        )}
        <Button
          name="ingredient-save"
          kind="primary"
          wide
          disabled={draft.amount != null && !(amount != null && amount > 0)}
          onClick={() => props.onSave(draft)}
        >
          Use this
        </Button>
        <Row>
          <Button name="ingredient-swap" wide onClick={props.onSwap}>
            Swap
          </Button>
          <Button name="ingredient-remove" kind="danger" wide onClick={props.onRemove}>
            Remove
          </Button>
        </Row>
      </Stack>
    </Sheet>
  );
}
