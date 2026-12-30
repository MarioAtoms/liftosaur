import { Food_containsDairy } from "./foods";
import { Ingredient_grams } from "./recipes";
import { IFood, IIngredient } from "./types";

export interface ISwapIdea {
  foodId: string;
  reason: string;
}

const SWAP_GROUPS: { ids: string[]; reason: string }[] = [
  { ids: ["chicken", "turkey", "tofu", "salmon"], reason: "Similar protein" },
  { ids: ["salmon", "csalmon"], reason: "Fresh or canned" },
  { ids: ["egg", "eggwhite"], reason: "More or fewer yolks" },
  { ids: ["blackbean", "pinto", "kidney", "chickpea"], reason: "Another bean" },
  { ids: ["broccoli", "cabbage", "zucchini", "greenbeans", "bokchoy", "spinach"], reason: "Another vegetable" },
  { ids: ["pb", "tahini", "almonds"], reason: "Another nut or seed" },
  { ids: ["almonds", "walnuts", "peanuts"], reason: "Another nut" },
  { ids: ["ricecooked", "potato", "sweetpotato"], reason: "Another starch" },
  { ids: ["honey", "maple", "sugar"], reason: "Another sweetener" },
  { ids: ["mango", "berries", "banana", "apple"], reason: "Another fruit" },
];

export const DAIRY_SWAPS: { pattern: RegExp; instead: string; foodId?: string }[] = [
  { pattern: /yogh?urt|kefir/i, instead: "Fortified soy milk with vegan protein powder", foodId: "soymilk" },
  { pattern: /whey|casein/i, instead: "Vegan protein powder", foodId: "powder" },
  { pattern: /butter|ghee/i, instead: "Olive oil", foodId: "oil" },
  { pattern: /heavy cream|cream|half/i, instead: "Light coconut milk, or soy milk with nut butter", foodId: "coconut" },
  { pattern: /parmesan/i, instead: "Nutritional yeast" },
  { pattern: /feta|tzatziki|ricotta/i, instead: "Tahini with lemon juice", foodId: "tahini" },
  { pattern: /cheese|cheddar|queso|cotija|mozzarella/i, instead: "Avocado or salsa", foodId: "avocado" },
  { pattern: /milk/i, instead: "Fortified soy milk", foodId: "soymilk" },
];

export function Swap_dairyIdea(name: string): { instead: string; foodId?: string } | undefined {
  const found = DAIRY_SWAPS.find((swap) => swap.pattern.test(name));
  return found == null ? undefined : { instead: found.instead, foodId: found.foodId };
}

export function Swap_ideas(ingredient: IIngredient, foods: Record<string, IFood>): ISwapIdea[] {
  const foodId = ingredient.parts[0]?.foodId;
  const ideas: ISwapIdea[] = [];
  const food = foodId != null ? foods[foodId] : undefined;
  const isDairy = food != null ? Food_containsDairy(food) : false;
  const dairy = isDairy ? Swap_dairyIdea(food!.name) : undefined;
  if (dairy?.foodId != null && foods[dairy.foodId] != null) {
    ideas.push({ foodId: dairy.foodId, reason: "Dairy-free" });
  }
  for (const group of SWAP_GROUPS) {
    if (foodId == null || !group.ids.includes(foodId)) {
      continue;
    }
    for (const id of group.ids) {
      if (id !== foodId && foods[id] != null && !ideas.some((idea) => idea.foodId === id)) {
        ideas.push({ foodId: id, reason: group.reason });
      }
    }
  }
  return ideas;
}

export function Swap_defaultGrams(ingredient: IIngredient): number {
  return Math.round(Ingredient_grams(ingredient));
}
