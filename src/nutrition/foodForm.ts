import { Amount_parse } from "./amounts";
import { Food_containsDairy } from "./foods";
import { Barcode_clean } from "./foodSources";
import { INutrientForm, NutrientForm_read, NutrientForm_text } from "./nutrientForm";
import { IFood } from "./types";

export interface IFoodForm {
  name: string;
  brand: string;
  per: "100g" | "100ml" | "serving";
  servingLabel: string;
  servingGrams: string;
  barcode: string;
  department: string;
  dairy: boolean;
  nutrients: INutrientForm;
}

export function FoodForm_from(food: IFood | undefined, barcode?: string): IFoodForm {
  return {
    name: food?.name ?? "",
    brand: food?.brand ?? "",
    per: food?.per ?? (food == null ? "serving" : "100g"),
    servingLabel: food?.servingLabel ?? "",
    servingGrams: food?.servingGrams != null ? String(food.servingGrams) : "",
    barcode: food?.barcode ?? barcode ?? "",
    department: food?.department ?? "Other",
    dairy: food != null && Food_containsDairy(food),
    nutrients: NutrientForm_text(food?.nutrients ?? {}),
  };
}

export type IFoodFormResult = { success: true; food: IFood } | { success: false; error: string };

export function FoodForm_read(form: IFoodForm, id: string, base: IFood | undefined, now: number): IFoodFormResult {
  if (form.name.trim() === "") {
    return { success: false, error: "Give the food a name." };
  }
  const nutrients = NutrientForm_read(form.nutrients);
  if (Object.keys(nutrients).length === 0) {
    return { success: false, error: "Enter at least one nutrient." };
  }
  const barcode = form.barcode.trim() === "" ? undefined : Barcode_clean(form.barcode);
  if (form.barcode.trim() !== "" && barcode == null) {
    return { success: false, error: "A barcode has 8 to 14 digits." };
  }
  const grams = Amount_parse(form.servingGrams);
  const food: IFood = {
    ...base,
    id,
    name: form.name.trim(),
    brand: form.brand.trim() || undefined,
    source: base?.source ?? "Entered by hand",
    per: form.per,
    servingLabel: form.servingLabel.trim() || undefined,
    servingGrams: grams != null && grams > 0 ? grams : undefined,
    barcode,
    department: form.department,
    dairy: form.dairy,
    nutrients,
    origin: base?.origin ?? "custom",
    updatedAt: now,
  };
  delete food.deletedAt;
  return { success: true, food };
}
