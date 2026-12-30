import { JSX, useMemo, useState } from "react";
import { Csv_guessMapping, Csv_importFoods, Csv_read, IFoodField, IFoodMapping } from "../csv";
import { Food_forPortion } from "../foods";
import { NUTRIENT_LABELS } from "../nutrients";
import { INutritionWrite, NUTRIENT_KEYS } from "../types";
import { useNutrition } from "./context";
import { MacroLine } from "./macros";
import { Problems } from "./problems";
import { Button, Select, Sheet, Stack } from "./ui";

const FIELDS: [IFoodField, string][] = [
  ["name", "Name"],
  ...NUTRIENT_KEYS.map((key): [IFoodField, string] => [key, NUTRIENT_LABELS[key]]),
  ["brand", "Brand"],
  ["servingLabel", "Serving name"],
  ["grams", "Serving weight (g)"],
  ["barcode", "Barcode"],
  ["department", "Grocery department"],
];

export function CsvFoodImport(props: { text: string; onClose: () => void }): JSX.Element {
  const { save, newId } = useNutrition();
  const table = useMemo(() => Csv_read(props.text), [props.text]);
  const [mapping, setMapping] = useState<IFoodMapping>(() => Csv_guessMapping(table.columns));
  const [basis, setBasis] = useState<"100g" | "serving">("serving");
  const result = useMemo(
    () => Csv_importFoods(table, mapping, basis, newId, Date.now()),
    [table, mapping, basis, newId]
  );
  const submit = async (): Promise<void> => {
    const writes = result.items.map((food): INutritionWrite => ({ store: "foods", key: food.id, value: food }));
    if (await save(writes, `Imported ${writes.length} foods`)) {
      props.onClose();
    }
  };
  return (
    <Sheet title="Import foods" name="csv-foods-preview" onClose={props.onClose}>
      <Stack>
        <Select
          label="The numbers are for"
          name="csv-basis"
          value={basis}
          options={[
            ["serving", "One serving"],
            ["100g", "100 grams"],
          ]}
          onChange={(value) => setBasis(value as "100g" | "serving")}
        />
        <div className="grid grid-cols-2 gap-3">
          {FIELDS.map(([field, label]) => (
            <Select
              key={field}
              label={label}
              name={`csv-map-${field}`}
              value={mapping[field] ?? ""}
              options={[["", "Not in the file"], ...table.columns.map((column): [string, string] => [column, column])]}
              onChange={(column) => setMapping({ ...mapping, [field]: column === "" ? undefined : column })}
            />
          ))}
        </div>
        <p className="font-semibold">First foods</p>
        <ul>
          {result.items.slice(0, 5).map((food) => (
            <li key={food.id} className="border-b border-border-neutral py-2">
              <span className="block text-sm">{food.name}</span>
              <MacroLine total={Food_forPortion(food, basis === "serving" ? { servings: 1 } : { grams: 100 })} />
            </li>
          ))}
        </ul>
        <Problems problems={result.problems} />
        <Button name="csv-foods-import" kind="primary" wide disabled={result.items.length === 0} onClick={submit}>
          Import {result.items.length} foods
        </Button>
      </Stack>
    </Sheet>
  );
}
