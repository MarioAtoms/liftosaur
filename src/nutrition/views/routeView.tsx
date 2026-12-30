import type { JSX } from "react";
import { IRoute } from "../navStack";
import { INutritionData } from "../types";
import { AddScreen } from "./addScreen";
import { BackupScreen } from "./backupScreen";
import { CookScreen } from "./cookScreen";
import { DeletedScreen } from "./deletedScreen";
import { FoodDataScreen } from "./foodDataScreen";
import { FoodEditScreen } from "./foodEditScreen";
import { FoodsScreen } from "./foodsScreen";
import { GroceryScreen } from "./groceryScreen";
import { LinksScreen } from "./linksScreen";
import { MealEditScreen } from "./mealEditScreen";
import { MoreScreen } from "./moreScreen";
import { NfcScreen } from "./nfcScreen";
import { PlanScreen } from "./planScreen";
import { PreferencesScreen } from "./preferencesScreen";
import { RecipeEditScreen } from "./recipeEditScreen";
import { RecipeScreen } from "./recipeScreen";
import { RecipesScreen } from "./recipesScreen";
import { ReportsScreen } from "./reportsScreen";
import { TargetsScreen } from "./targetsScreen";
import { TodayScreen } from "./todayScreen";
import { UsualsScreen } from "./usualsScreen";

const TITLES: Partial<Record<IRoute["name"], string>> = {
  today: "Nutrition",
  recipes: "Recipes",
  recipe: "Recipe",
  cook: "Cooking",
  grocery: "Grocery list",
  plan: "Meal plan",
  reports: "Trends",
  more: "More",
  targets: "Targets and schedule",
  preferences: "Preferences",
  nfc: "NFC tags",
  links: "Links and shortcuts",
  foods: "Foods",
  usuals: "Usuals",
  backup: "Backup, export and import",
  "food-data": "Food data",
  deleted: "Deleted items",
};

export function Route_title(route: IRoute, data: INutritionData): string {
  if (route.name === "add") {
    const section = data.settings.sections.find((row) => row.id === route.sectionId);
    return `Add to ${section?.name.toLowerCase() ?? "your log"}`;
  }
  if (route.name === "recipe-edit" || route.name === "food-edit" || route.name === "meal-edit") {
    const noun = route.name === "recipe-edit" ? "recipe" : route.name === "food-edit" ? "food" : "usual";
    return route.id != null ? `Edit ${noun}` : `New ${noun}`;
  }
  return TITLES[route.name] ?? "Nutrition";
}

export function RouteView(props: { route: IRoute }): JSX.Element {
  const { route } = props;
  switch (route.name) {
    case "add":
      return <AddScreen date={route.date} sectionId={route.sectionId} />;
    case "recipes":
      return <RecipesScreen favorites={route.favorites} />;
    case "recipe":
      return <RecipeScreen id={route.id} />;
    case "recipe-edit":
      return <RecipeEditScreen id={route.id} draft={route.draft} />;
    case "cook":
      return <CookScreen id={route.id} servings={route.servings} />;
    case "grocery":
      return <GroceryScreen />;
    case "plan":
      return <PlanScreen />;
    case "reports":
      return <ReportsScreen />;
    case "more":
      return <MoreScreen />;
    case "targets":
      return <TargetsScreen />;
    case "preferences":
      return <PreferencesScreen />;
    case "nfc":
      return <NfcScreen />;
    case "links":
      return <LinksScreen />;
    case "foods":
      return <FoodsScreen />;
    case "food-edit":
      return <FoodEditScreen id={route.id} barcode={route.barcode} />;
    case "usuals":
      return <UsualsScreen />;
    case "meal-edit":
      return <MealEditScreen id={route.id} />;
    case "backup":
      return <BackupScreen />;
    case "food-data":
      return <FoodDataScreen />;
    case "deleted":
      return <DeletedScreen />;
    default:
      return <TodayScreen date={route.name === "today" ? route.date : undefined} />;
  }
}
