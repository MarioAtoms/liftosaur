import { Amount_format, Amount_parse, Amount_toGrams } from "./amounts";
import { Food_servingLabel, Meal_needsWeight } from "./foods";
import { Recipe_batchGrams, Recipe_forLogging } from "./recipes";
import { IFood, INutritionData, IPortion, IRecipe, ITargetKind } from "./types";

export interface IPortionUnit {
  id: string;
  label: string;
}

const GRAMS: IPortionUnit = { id: "g", label: "grams" };
const OUNCES: IPortionUnit = { id: "oz", label: "ounces" };

export function PortionText_units(
  data: INutritionData,
  kind: ITargetKind,
  id: string,
  logged?: IRecipe
): IPortionUnit[] {
  if (kind === "meal") {
    return Meal_needsWeight(data.meals[id]) ? [GRAMS, OUNCES] : [{ id: "serving", label: "servings" }];
  }
  if (kind === "recipe") {
    const serving = { id: "serving", label: "servings" };
    const recipe = logged ?? Recipe_forLogging(data.recipes[id], data.recipes);
    const label = recipe.cookedGrams != null ? "grams, cooked" : "grams, before cooking";
    return Recipe_batchGrams(recipe) > 0 ? [serving, { id: "g", label }] : [serving];
  }
  const food = data.foods[id];
  const units: IPortionUnit[] = [];
  if (food.per === "serving" || food.servingGrams != null) {
    units.push({ id: "serving", label: Food_servingLabel(food) });
  }
  if (food.per !== "serving" || food.servingGrams != null) {
    units.push(...(food.per === "100ml" ? [{ id: "g", label: "ml" }] : [GRAMS, OUNCES]));
  }
  (food.portions ?? []).forEach((portion, index) => units.push({ id: `p${index}`, label: portion.label }));
  return units;
}

function exactText(value: number, unit?: string): string {
  const text = Amount_format(value, unit);
  const shown = Amount_parse(text);
  return shown != null && Math.abs(shown - value) < 0.002 ? text : String(Number(value.toFixed(2)));
}

export function PortionText_start(units: IPortionUnit[], portion: IPortion): { text: string; unit: string } {
  if (portion.grams != null && units.some((unit) => unit.id === "g")) {
    return { text: exactText(portion.grams, "g"), unit: "g" };
  }
  if (portion.servings != null && units.some((unit) => unit.id === "serving")) {
    return { text: exactText(portion.servings), unit: "serving" };
  }
  return { text: "", unit: units[0]?.id ?? "serving" };
}

export function PortionText_parse(text: string, unit: string, food?: IFood): IPortion | undefined {
  const amount = Amount_parse(text);
  if (amount == null || !(amount > 0)) {
    return undefined;
  }
  if (unit === "serving") {
    return { servings: amount };
  }
  const named = unit.startsWith("p") ? food?.portions?.[Number(unit.slice(1))] : undefined;
  if (named != null) {
    return { grams: amount * named.grams };
  }
  return { grams: unit === "oz" ? Amount_toGrams(amount, "oz") : amount };
}

export function PortionText_step(text: string, unit: string, direction: 1 | -1): string {
  const amount = Amount_parse(text) ?? 0;
  const step = unit === "g" ? 25 : 0.5;
  return Amount_format(Math.max(step, amount + step * direction), unit === "g" ? "g" : undefined);
}
