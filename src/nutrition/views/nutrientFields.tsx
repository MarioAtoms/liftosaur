import type { JSX } from "react";
import { NUTRIENT_LABELS, Nutrients_unit } from "../nutrients";
import { INutrientForm } from "../nutrientForm";
import { INutrientKey } from "../types";
import { NumberField } from "./ui";

const ORDER: INutrientKey[] = ["protein", "calories", "carbs", "fat", "fiber", "satFat"];

export function NutrientFields(props: { value: INutrientForm; onChange: (value: INutrientForm) => void }): JSX.Element {
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        {ORDER.map((key) => (
          <NumberField
            key={key}
            label={`${NUTRIENT_LABELS[key]} (${Nutrients_unit(key)})`}
            name={`nutrient-${key}`}
            value={props.value[key]}
            onText={(text) => props.onChange({ ...props.value, [key]: text })}
          />
        ))}
      </div>
      <p className="mt-1 text-xs text-text-secondary">Leave a box empty if you don&apos;t know the value.</p>
    </div>
  );
}
