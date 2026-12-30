import { Amount_convert, Amount_format, Amount_kind, Amount_unitLabel } from "./amounts";
import { Search_normalize } from "./foodSearch";
import { Recipe_forLogging, Recipe_scale } from "./recipes";
import {
  IFood,
  IGroceryItem,
  IGroceryList,
  IGroceryQuantity,
  IIngredient,
  INutritionData,
  INutritionSettings,
} from "./types";

const DESCRIPTORS =
  /\b(small|medium|large|extra|chopped|diced|sliced|shredded|crushed|grated|ground|cold|fresh|ripe|boneless|skinless|plain|toasted|dry[- ]roasted|roasted|low[- ]sodium|unsweetened|hard[- ]boiled|frozen|canned|baby|english|roma)\b/g;

const SINGULARS: Record<string, string> = { potatoes: "potato", tomatoes: "tomato", leaves: "leaf" };

// The book counts these with the numbers of a similar food, but they are separate things to buy.
const OWN_PRODUCTS = ["lemongrass", "salsa", "doubanjiang", "diced tomatoes", "cherry tomatoes", "brown sugar"];

export function Grocery_key(ingredient: IIngredient): string {
  if (OWN_PRODUCTS.some((product) => ingredient.name.toLowerCase().includes(product))) {
    return `product:${Grocery_fullName(ingredient.name)}`;
  }
  const foodId = ingredient.parts.length === 1 ? ingredient.parts[0].foodId : undefined;
  return foodId != null ? `food:${foodId}` : `name:${baseName(ingredient.name)}`;
}

function baseName(name: string): string {
  return Grocery_fullName(name.toLowerCase().replace(DESCRIPTORS, " "));
}

export function Grocery_fullName(name: string): string {
  const plain = Search_normalize(name);
  return (plain === "" ? name.trim().toLowerCase() : plain)
    .split(" ")
    .filter((word) => word !== "" && !["and", "of", "for", "the"].includes(word))
    .map((word) => SINGULARS[word] ?? word.replace(/([^s])s$/, "$1"))
    .join(" ");
}

export interface IGrocerySource {
  recipeId?: string;
  mealId?: string;
  servings: number;
}

export interface IGroceryOptions {
  includeOptional: boolean;
  includeSharing: boolean;
  riceAsDry: boolean;
}

export const GROCERY_DEFAULTS: IGroceryOptions = { includeOptional: false, includeSharing: false, riceAsDry: false };

export const COOKED_RICE_PER_DRY_GRAM = 2.8;

export function Grocery_ingredients(
  data: INutritionData,
  source: IGrocerySource
): { ingredient: IIngredient; from: string }[] {
  if (source.recipeId != null) {
    const root = data.recipes[source.recipeId];
    if (root == null) {
      return [];
    }
    const recipe = Recipe_forLogging(root, data.recipes);
    return Recipe_scale(recipe, source.servings).ingredients.map((ingredient) => ({ ingredient, from: recipe.name }));
  }
  const meal = source.mealId != null ? data.meals[source.mealId] : undefined;
  if (meal == null) {
    return [];
  }
  return meal.items.flatMap((item) => {
    if (item.kind === "recipe") {
      return Grocery_ingredients(data, { recipeId: item.id, servings: item.servings * source.servings });
    }
    const food = item.kind === "food" ? data.foods[item.id] : undefined;
    const name = item.kind === "custom" ? item.name : (food?.name ?? "Deleted food");
    const weighed = item.kind === "food" && item.grams == null && item.servings == null;
    const each = item.kind === "food" ? (weighed ? meal.defaultPortion?.grams : item.grams) : undefined;
    const grams = each != null ? each * source.servings : undefined;
    const count = item.kind === "food" && item.servings != null ? item.servings * source.servings : undefined;
    const ingredient: IIngredient = {
      id: item.kind === "custom" ? item.name : item.id,
      text: name,
      amount: grams ?? count ?? null,
      unit: grams != null ? "g" : count != null ? (food?.servingLabel ?? "serving") : null,
      name,
      department: food?.department ?? "Other",
      parts: food != null ? [{ foodId: food.id, grams: grams ?? 0 }] : [],
    };
    return [{ ingredient, from: meal.name }];
  });
}

export function Grocery_build(
  data: INutritionData,
  sources: IGrocerySource[],
  options: IGroceryOptions,
  previous: IGroceryList | undefined,
  now: number
): IGroceryList {
  const items = new Map<string, IGroceryItem>();
  const bought = new Set<string>();
  for (const item of previous?.items ?? []) {
    items.set(item.key, { ...item, quantities: [...item.quantities], from: [...item.from], notes: [...item.notes] });
  }
  for (const item of items.values()) {
    if (item.checked || (item.have && !Grocery_isStaple(item, data.settings))) {
      bought.add(item.key);
    }
  }
  for (const source of sources) {
    for (const { ingredient, from } of Grocery_ingredients(data, source)) {
      const skip = (ingredient.optional && !options.includeOptional) || (ingredient.sharing && !options.includeSharing);
      if (!skip) {
        addIngredient(items, bought, ingredient, from, data, options);
      }
    }
  }
  return { id: "current", items: [...items.values()], updatedAt: now };
}

function addIngredient(
  items: Map<string, IGroceryItem>,
  bought: Set<string>,
  ingredient: IIngredient,
  from: string,
  data: INutritionData,
  options: IGroceryOptions
): void {
  const line = options.riceAsDry ? cookedRiceAsDry(ingredient) : ingredient;
  const key = Grocery_key(line);
  const foodId = line.parts.length === 1 ? line.parts[0].foodId : undefined;
  const food = foodId != null ? data.foods[foodId] : undefined;
  const name = groceryName(line, foodId);
  const empty = { quantities: [], notes: [], from: [], checked: false };
  const known = items.get(key);
  const item: IGroceryItem = known ?? {
    id: key,
    key,
    name,
    department: data.settings.itemDepartments[key] ?? line.department,
    ...empty,
  };
  const isBought = bought.delete(key);
  if (isBought) {
    Object.assign(item, { ...empty, have: false });
  }
  if (!item.from.includes(from)) {
    item.from.push(from);
  }
  if ((known == null || isBought) && Grocery_isStaple(item, data.settings)) {
    item.have = true;
  }
  const quantity = lineQuantity(line, options);
  if (quantity != null) {
    item.quantities = mergeQuantity(item.quantities, quantity, food);
  }
  if (options.riceAsDry && ingredient !== line && !item.notes.includes(DRY_RICE_NOTE)) {
    item.notes.push(DRY_RICE_NOTE);
  }
  items.set(key, item);
}

const DRY_RICE_NOTE = "Includes cooked rice turned into dry rice, about 1 g dry for 2.8 g cooked";

function cookedRiceAsDry(ingredient: IIngredient): IIngredient {
  if (ingredient.parts.length !== 1 || ingredient.parts[0].foodId !== "ricecooked") {
    return ingredient;
  }
  const grams = ingredient.parts[0].grams / COOKED_RICE_PER_DRY_GRAM;
  return {
    ...ingredient,
    name: "dry white rice",
    amount: ingredient.amount == null ? null : grams,
    unit: ingredient.amount == null ? null : "g",
    department: "Pantry",
    parts: [{ foodId: "rice", grams }],
  };
}

function groceryName(ingredient: IIngredient, foodId: string | undefined): string {
  if (foodId === "ricecooked") {
    return "cooked white rice";
  }
  if (foodId === "rice") {
    return "dry white rice";
  }
  return ingredient.name.replace(/^(small|medium|large|extra) /, "");
}

function lineQuantity(ingredient: IIngredient, options: IGroceryOptions): IGroceryQuantity | undefined {
  if (ingredient.amount == null || ingredient.unit == null || ingredient.unit === "to taste") {
    return undefined;
  }
  if (ingredient.unit === "g protein") {
    return { amount: ingredient.parts[0]?.grams ?? 0, unit: "g" };
  }
  if (options.riceAsDry && ingredient.unit !== "g" && ingredient.parts[0]?.foodId === "rice") {
    return { amount: ingredient.parts[0].grams, unit: "g" };
  }
  const size = ingredient.packageSize;
  const unit =
    ingredient.unit === "can" && size != null ? `can (${Amount_format(size.amount)} ${size.unit})` : ingredient.unit;
  return { amount: ingredient.amountMax ?? ingredient.amount, unit };
}

function mergeQuantity(
  quantities: IGroceryQuantity[],
  next: IGroceryQuantity,
  food: IFood | undefined
): IGroceryQuantity[] {
  const index = quantities.findIndex((quantity) => Amount_convert(1, next.unit, quantity.unit, food) != null);
  if (index < 0) {
    return [...quantities, next];
  }
  const unit = biggerUnit(quantities[index], next, food);
  const total =
    (Amount_convert(quantities[index].amount, quantities[index].unit, unit, food) ?? 0) +
    (Amount_convert(next.amount, next.unit, unit, food) ?? 0);
  return quantities.map((quantity, i) => (i === index ? { amount: total, unit } : quantity));
}

function biggerUnit(a: IGroceryQuantity, b: IGroceryQuantity, food: IFood | undefined): string {
  const ratio = Amount_convert(1, b.unit, a.unit, food);
  return ratio != null && ratio > 1 && Amount_kind(b.unit) === Amount_kind(a.unit) ? b.unit : a.unit;
}

export function Grocery_quantityText(quantity: IGroceryQuantity): string {
  if (quantity.unit === "item" || quantity.unit.startsWith("can")) {
    const whole = Math.ceil(quantity.amount - 0.02);
    const exact = Amount_format(quantity.amount);
    const label = quantity.unit === "item" ? "" : ` ${quantity.unit.replace(/^can/, whole > 1 ? "cans" : "can")}`;
    return exact === String(whole) ? `${whole}${label}` : `${whole}${label} (recipes use ${exact})`;
  }
  return `${Amount_format(quantity.amount, quantity.unit)} ${Amount_unitLabel(quantity.unit, quantity.amount)}`.trim();
}

export function Grocery_itemText(item: IGroceryItem): string {
  const quantity = item.quantities.map(Grocery_quantityText).join(" + ");
  return quantity === "" ? item.name : `${item.name}: ${quantity}`;
}

export function Grocery_groups(
  list: IGroceryList | undefined,
  settings: INutritionSettings
): { department: string; items: IGroceryItem[] }[] {
  const departments = [...settings.departments];
  for (const item of list?.items ?? []) {
    if (!departments.includes(item.department)) {
      departments.push(item.department);
    }
  }
  return departments
    .map((department) => ({
      department,
      items: (list?.items ?? [])
        .filter((item) => item.department === department)
        .sort((a, b) => Number(a.checked ?? false) - Number(b.checked ?? false) || a.name.localeCompare(b.name)),
    }))
    .filter((group) => group.items.length > 0);
}

export function Grocery_toBuy(list: IGroceryList | undefined): IGroceryItem[] {
  return (list?.items ?? []).filter((item) => !item.have);
}

export function Grocery_text(list: IGroceryList, settings: INutritionSettings): string {
  return Grocery_groups({ ...list, items: Grocery_toBuy(list) }, settings)
    .map((group) =>
      [
        group.department,
        ...group.items.map((item) => `${item.checked ? "[x]" : "[ ]"} ${Grocery_itemText(item)}`),
      ].join("\n")
    )
    .join("\n\n");
}

export function Grocery_customItem(name: string, settings: INutritionSettings): IGroceryItem {
  const key = `typed:${Grocery_fullName(name)}`;
  return {
    id: key,
    key,
    name: name.trim(),
    department: settings.itemDepartments[key] ?? "Other",
    quantities: [],
    notes: [],
    from: [],
    custom: true,
  };
}

export function Grocery_isStaple(item: IGroceryItem, settings: INutritionSettings): boolean {
  return settings.staples.some((staple) => isStapleFor(staple, item));
}

function isStapleFor(staple: string, item: IGroceryItem): boolean {
  return staple === item.key || Grocery_fullName(staple) === Grocery_fullName(item.name);
}

export function Grocery_toggleStaple(item: IGroceryItem, settings: INutritionSettings): INutritionSettings {
  const staples = Grocery_isStaple(item, settings)
    ? settings.staples.filter((staple) => !isStapleFor(staple, item))
    : [...settings.staples, item.key.startsWith("food:") ? item.key : item.name];
  return { ...settings, staples };
}
