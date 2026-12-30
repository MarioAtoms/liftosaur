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

// The form shows rounded values, so an untouched box keeps the exact number behind it.
export function NutrientForm_read(form: INutrientForm, exact: INutrients = {}): INutrients {
  const nutrients: INutrients = {};
  const shown = NutrientForm_text(exact);
  for (const key of NUTRIENT_KEYS) {
    const value = form[key] === shown[key] ? exact[key] : Amount_parse(form[key]);
    if (value != null && value >= 0) {
      nutrients[key] = value;
    }
  }
  return nutrients;
}
