import { Portion_label } from "./amounts";
import { ILinkScreen, INutritionData, ITagAction } from "./types";

const SCREEN_LABELS: Partial<Record<ILinkScreen, string>> = {
  today: "Today",
  recipes: "Recipes",
  favorites: "Favorite recipes",
  grocery: "Grocery list",
  reports: "Trends",
  plan: "Meal plan",
};

export const TAG_SCREENS = Object.entries(SCREEN_LABELS) as [ILinkScreen, string][];

export function TagText_target(action: ITagAction | undefined, data: INutritionData): string {
  if (action == null) {
    return "Nothing assigned yet";
  }
  if (action.type === "repeat-last") {
    return "Logs the last item again";
  }
  if (action.type === "copy-yesterday") {
    return "Copies yesterday's meals";
  }
  if (action.type === "open") {
    return `Opens ${SCREEN_LABELS[action.screen] ?? action.screen}`;
  }
  const table = action.kind === "food" ? data.foods : action.kind === "meal" ? data.meals : data.recipes;
  const row = table[action.id];
  if (row == null || row.deletedAt != null) {
    return "Its meal was deleted. Pick another one.";
  }
  return `Logs ${row.name}${action.portion != null ? `, ${Portion_label(action.portion)}` : ""}`;
}
