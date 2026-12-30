import { Amount_parse } from "./amounts";
import { INutrientKey, INutrients, NUTRIENT_KEYS } from "./types";

export type INutrientForm = Record<INutrientKey, string>;

export function NutrientForm_text(nutrients: INutrients): INutrientForm {
  const form = {} as INutrientForm;
  for (const key of NUTRIENT_KEYS) {
    const value = nutrients[key];
    form[key] = value == null ? "" : String(Math.round(value * 10) / 10);
  }
  return form;
}

export function NutrientForm_read(form: INutrientForm): INutrients {
  const nutrients: INutrients = {};
  for (const key of NUTRIENT_KEYS) {
    const value = Amount_parse(form[key]);
    if (value != null && value >= 0) {
      nutrients[key] = value;
    }
  }
  return nutrients;
}
