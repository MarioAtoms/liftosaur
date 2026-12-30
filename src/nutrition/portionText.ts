import { Amount_format, Amount_parse, Amount_toGrams } from "./amounts";
import { Food_defaultPortion, Food_servingLabel, Meal_needsWeight } from "./foods";
import { Recipe_batchGrams, Recipe_forLogging } from "./recipes";
import { IFood, ILogEntry, INutritionData, IPortion, IRecipe, ITargetKind } from "./types";

export interface IPortionUnit {
  id: string;
  label: string;
}

const GRAMS: IPortionUnit = { id: "g", label: "grams" };
const SERVINGS: IPortionUnit = { id: "serving", label: "servings" };
const COOKED: IPortionUnit = { id: "cooked", label: "grams, cooked" };
const RAW: IPortionUnit = { id: "g", label: "grams, before cooking" };
const OUNCES: IPortionUnit = { id: "oz", label: "ounces" };

export function PortionText_units(
  data: INutritionData,
  kind: ITargetKind,
  id: string,
  logged?: IRecipe
): IPortionUnit[] {
  if (kind === "meal") {
    return Meal_needsWeight(data.meals[id]) ? [GRAMS, OUNCES] : [SERVINGS];
  }
  if (kind === "recipe") {
    const recipe = logged ?? Recipe_forLogging(data.recipes[id], data.recipes);
    const cooked = recipe.cookedGrams != null ? [COOKED] : [];
    const raw = Recipe_batchGrams(recipe) > 0 ? [RAW] : [];
    return [SERVINGS, ...cooked, ...raw];
  }
  const food = data.foods[id];
  const units: IPortionUnit[] = [];
  if (food.per === "serving" || food.servingGrams != null) {
    units.push({ id: "serving", label: Food_servingLabel(food) });
  }
  if (food.per !== "serving" || food.servingGrams != null) {
    units.push(...(food.per === "100ml" ? [{ id: "g", label: "ml" }] : [GRAMS, OUNCES]));
  }
  if (food.gramsPerItem != null && food.per !== "serving") {
    units.push({ id: "item", label: "whole" });
  }
  (food.portions ?? []).forEach((portion, index) => units.push({ id: `p${index}`, label: portion.label }));
  return units;
}

export function PortionText_entryUnits(data: INutritionData, entry: ILogEntry): IPortionUnit[] {
  const { grams, cooked } = entry.portion;
  const own = grams == null ? SERVINGS : cooked ? COOKED : entry.kind === "recipe" ? RAW : GRAMS;
  if (entry.kind === "recipe") {
    const { servingWeight } = entry;
    const weights = [...(servingWeight?.cooked ? [COOKED] : []), ...(servingWeight?.raw ? [RAW] : [])];
    return weights.length > 0 ? [SERVINGS, ...weights] : [own];
  }
  if (entry.kind === "food" && entry.refId != null && data.foods[entry.refId] != null) {
    const units = PortionText_units(data, "food", entry.refId).filter(
      (unit) => (unit.id !== "serving") === (grams != null)
    );
    return units.length > 0 ? units : [own];
  }
  return entry.kind === "meal" && grams != null ? [GRAMS, OUNCES] : [own];
}

function exactText(value: number, unit?: string): string {
  const text = Amount_format(value, unit);
  const shown = Amount_parse(text);
  return shown != null && Math.abs(shown - value) < 0.002 ? text : String(Number(value.toFixed(2)));
}

export function PortionText_start(units: IPortionUnit[], portion: IPortion): { text: string; unit: string } {
  const weight = portion.cooked ? "cooked" : "g";
  if (portion.grams != null && units.some((unit) => unit.id === weight)) {
    return { text: exactText(portion.grams, "g"), unit: weight };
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
  if (unit === "cooked") {
    return { grams: amount, cooked: true };
  }
  if (unit === "item") {
    return food?.gramsPerItem != null ? { grams: amount * food.gramsPerItem } : undefined;
  }
  const named = unit.startsWith("p") ? food?.portions?.[Number(unit.slice(1))] : undefined;
  if (named != null) {
    return { grams: amount * named.grams };
  }
  return { grams: unit === "oz" ? Amount_toGrams(amount, "oz") : amount };
}

export function PortionText_step(text: string, unit: string, direction: 1 | -1): string {
  const amount = Amount_parse(text) ?? 0;
  const inGrams = unit === "g" || unit === "cooked";
  const step = inGrams ? 25 : 0.5;
  return Amount_format(Math.max(step, amount + step * direction), inGrams ? "g" : undefined);
}

export function PortionText_startFood(units: IPortionUnit[], food: IFood): { text: string; unit: string } {
  const whole = units.find((unit) => unit.id === "serving" || unit.id === "item");
  return whole != null ? { text: "1", unit: whole.id } : PortionText_start(units, Food_defaultPortion(food));
}
