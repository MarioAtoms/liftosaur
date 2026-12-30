import { IRecipe, ILinkScreen } from "./types";

export type IRoute =
  | { name: "today"; date?: string }
  | { name: "add"; date: string; sectionId: string }
  | { name: "recipes"; favorites?: boolean }
  | { name: "recipe"; id: string }
  | { name: "recipe-edit"; id?: string; draft?: IRecipe }
  | { name: "cook"; id: string; servings: number }
  | { name: "grocery" }
  | { name: "plan" }
  | { name: "reports" }
  | { name: "more" }
  | { name: "targets" }
  | { name: "preferences" }
  | { name: "nfc" }
  | { name: "links" }
  | { name: "foods" }
  | { name: "food-edit"; id?: string; barcode?: string }
  | { name: "usuals" }
  | { name: "meal-edit"; id?: string }
  | { name: "backup" }
  | { name: "deleted" }
  | { name: "food-data" };

export type ITabName = "today" | "recipes" | "grocery" | "reports" | "more";

export const TAB_NAMES: ITabName[] = ["today", "recipes", "grocery", "reports", "more"];

export function NavStack_same(stack: IRoute[], route: IRoute): boolean {
  return JSON.stringify(stack[stack.length - 1]) === JSON.stringify(route);
}

export function NavStack_depth(stack: IRoute[]): number {
  return stack.length + (stack[0]?.name === "today" ? 0 : 1);
}

export function NavStack_push(stack: IRoute[], route: IRoute): IRoute[] {
  if (NavStack_same(stack, route)) {
    return stack;
  }
  return isTab(route) ? [route] : [...stack, route];
}

export function NavStack_replace(stack: IRoute[], route: IRoute): IRoute[] {
  return [...stack.slice(0, -1), route];
}

export function NavStack_pop(stack: IRoute[]): IRoute[] {
  if (stack.length > 1) {
    return stack.slice(0, -1);
  }
  return stack[0]?.name === "today" ? [] : [{ name: "today" }];
}

export function NavStack_tab(stack: IRoute[]): ITabName {
  const root = stack[0]?.name;
  return TAB_NAMES.find((name) => name === root) ?? "today";
}

function isTab(route: IRoute): boolean {
  return TAB_NAMES.some((name) => name === route.name);
}

export function NavStack_forScreen(screen: ILinkScreen, id?: string): IRoute[] {
  switch (screen) {
    case "recipe":
      return id != null ? [{ name: "recipes" }, { name: "recipe", id }] : [{ name: "recipes" }];
    case "favorites":
      return [{ name: "recipes", favorites: true }];
    case "nfc":
      return [{ name: "more" }, { name: "nfc" }];
    case "usuals":
      return [{ name: "more" }, { name: "usuals" }];
    case "plan":
      return [{ name: "grocery" }, { name: "plan" }];
    default:
      return [{ name: screen }];
  }
}
