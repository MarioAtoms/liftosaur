import { INutrientKey, INutrients, INutritionTotal, NUTRIENT_KEYS } from "./types";

export const NUTRIENT_LABELS: Record<INutrientKey, string> = {
  calories: "Calories",
  protein: "Protein",
  carbs: "Carbs",
  fat: "Fat",
  fiber: "Fiber",
  satFat: "Sat fat",
};

export function Nutrients_unit(key: INutrientKey): string {
  return key === "calories" ? "kcal" : "g";
}

export function Nutrients_known(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function Nutrients_clean(nutrients: INutrients): INutrients {
  const result: INutrients = {};
  for (const key of NUTRIENT_KEYS) {
    const value = nutrients[key];
    if (Nutrients_known(value)) {
      result[key] = value;
    }
  }
  return result;
}

export function Nutrients_missing(nutrients: INutrients): INutrientKey[] {
  return NUTRIENT_KEYS.filter((key) => !Nutrients_known(nutrients[key]));
}

export function Nutrients_scale(nutrients: INutrients, factor: number): INutrients {
  const result: INutrients = {};
  for (const key of NUTRIENT_KEYS) {
    const value = nutrients[key];
    if (Nutrients_known(value)) {
      result[key] = value * factor;
    }
  }
  return result;
}

export function Nutrients_total(nutrients: INutrients): INutritionTotal {
  const clean = Nutrients_clean(nutrients);
  return { nutrients: clean, unknown: Nutrients_missing(clean) };
}

export function Nutrients_scaleTotal(total: INutritionTotal, factor: number): INutritionTotal {
  return { nutrients: Nutrients_scale(total.nutrients, factor), unknown: total.unknown };
}

// A nutrient with no known part stays absent, so a missing label value never reads as zero.
export function Nutrients_sum(parts: INutritionTotal[]): INutritionTotal {
  const nutrients: INutrients = {};
  const unknown = new Set<INutrientKey>();
  for (const part of parts) {
    for (const key of NUTRIENT_KEYS) {
      const value = part.nutrients[key];
      if (Nutrients_known(value)) {
        nutrients[key] = (nutrients[key] ?? 0) + value;
      }
      if (part.unknown.includes(key)) {
        unknown.add(key);
      }
    }
  }
  if (parts.length === 0) {
    for (const key of NUTRIENT_KEYS) {
      nutrients[key] = 0;
    }
  }
  return { nutrients, unknown: NUTRIENT_KEYS.filter((key) => unknown.has(key)) };
}

export function Nutrients_round(value: number, key: INutrientKey): number {
  if (key === "satFat" && value < 10) {
    return Math.round(value * 10) / 10;
  }
  return Math.round(value);
}

export function Nutrients_format(total: INutritionTotal, key: INutrientKey): string {
  const value = total.nutrients[key];
  const isUnknown = total.unknown.includes(key);
  if (!Nutrients_known(value)) {
    return "unknown";
  }
  return `${Nutrients_round(value, key)}${isUnknown ? "+" : ""}`;
}

export function Nutrients_formatWithUnit(total: INutritionTotal, key: INutrientKey): string {
  const text = Nutrients_format(total, key);
  return text === "unknown" ? text : `${text} ${Nutrients_unit(key)}`;
}
