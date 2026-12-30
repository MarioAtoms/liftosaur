import { JSX, useState } from "react";
import { Diary_entriesFor, Diary_refreshed } from "../diary";
import { FoodForm_from, FoodForm_read, FoodForm_usesByWeight, IFoodForm } from "../foodForm";
import { Link_build } from "../links";
import { Session_base } from "../session";
import { INutritionWrite } from "../types";
import { useNutrition } from "./context";
import { Share_text } from "./files";
import { NutrientFields } from "./nutrientFields";
import { Button, Empty, Field, Notice, NumberField, Row, Select, Stack, Toggle } from "./ui";
import { useUnsaved } from "./unsaved";

export function FoodEditScreen(props: { id?: string; barcode?: string }): JSX.Element {
  const { data, save, back, notify, newId } = useNutrition();
  const existing = props.id != null ? data.foods[props.id] : undefined;
  const [id] = useState(() => props.id ?? newId());
  const [form, setForm] = useState(() => FoodForm_from(existing, props.barcode));
  const [error, setError] = useState<string>();
  const [start] = useState(form);
  const saved = useUnsaved(JSON.stringify(form) !== JSON.stringify(start));
  if (props.id != null && (existing == null || existing.deletedAt != null)) {
    return <Empty>This food was deleted.</Empty>;
  }
  const change = (next: Partial<IFoodForm>): void => setForm({ ...form, ...next });
  const submit = async (): Promise<void> => {
    const result = FoodForm_read(form, id, existing, Date.now(), FoodForm_usesByWeight(data, id));
    if (!result.success) {
      setError(result.error);
      return;
    }
    setError(undefined);
    if (await save([{ store: "foods", key: id, value: result.food }], `Saved ${result.food.name}`)) {
      saved();
      back();
    }
  };
  const remove = async (): Promise<void> => {
    const value = { ...existing!, deletedAt: Date.now() };
    if (await save([{ store: "foods", key: id, value }], `Deleted ${existing!.name}`)) {
      saved();
      back();
    }
  };
  const past = Diary_entriesFor(data, "food", id);
  const updatePast = (): void => {
    const writes = past.flatMap((entry): INutritionWrite[] => {
      const value = Diary_refreshed(entry, data);
      return value != null ? [{ store: "logs", key: entry.id, value }] : [];
    });
    save(writes, `Updated ${writes.length} past entries`);
  };
  const link = Link_build(Session_base(), { type: "log", kind: "food", id });
  return (
    <div className="pb-8" data-testid="food-editor">
      <Stack>
        <Field label="Name" name="food-name" value={form.name} onText={(name) => change({ name })} />
        <Row>
          <Field label="Brand (optional)" name="food-brand" value={form.brand} onText={(brand) => change({ brand })} />
          <Field
            label="Barcode (optional)"
            name="food-barcode"
            inputMode="numeric"
            value={form.barcode}
            onText={(barcode) => change({ barcode })}
          />
        </Row>
        <Select
          label="The numbers below are for"
          name="food-per"
          value={form.per}
          options={[
            ["serving", "One serving"],
            ["100g", "100 grams"],
            ["100ml", "100 milliliters"],
          ]}
          onChange={(value) => change({ per: value as IFoodForm["per"] })}
        />
        <Row>
          <Field
            label="Serving name"
            name="food-serving-label"
            placeholder="scoop, slice, cup"
            value={form.servingLabel}
            onText={(servingLabel) => change({ servingLabel })}
          />
          <NumberField
            label="Serving weight (g)"
            name="food-serving-grams"
            value={form.servingGrams}
            onText={(servingGrams) => change({ servingGrams })}
          />
        </Row>
        <NutrientFields value={form.nutrients} onChange={(nutrients) => change({ nutrients })} />
        <Select
          label="Grocery department"
          name="food-department"
          value={form.department}
          options={[...new Set([...data.settings.departments, form.department])].map((name) => [name, name])}
          onChange={(department) => change({ department })}
        />
        <Toggle name="food-dairy" label="Contains dairy" checked={form.dairy} onChange={(dairy) => change({ dairy })} />
        {existing != null && <p className="text-xs text-text-secondary">Source: {existing.source}</p>}
        {existing?.note != null && <p className="text-xs text-text-secondary">{existing.note}</p>}
        {error != null && <Notice tone="error">{error}</Notice>}
        <Button name="food-save" kind="primary" wide onClick={submit}>
          Save food
        </Button>
        {existing != null && (
          <div className="flex flex-wrap gap-2">
            <Button name="food-link" small onClick={() => Share_text(existing.name, link, notify)}>
              Share log link
            </Button>
            {past.length > 0 && (
              <Button name="food-update-past" small onClick={updatePast}>
                Update {past.length} past {past.length === 1 ? "entry" : "entries"}
              </Button>
            )}
            <Button name="food-delete" small kind="danger" onClick={remove}>
              Delete
            </Button>
          </div>
        )}
      </Stack>
    </div>
  );
}
