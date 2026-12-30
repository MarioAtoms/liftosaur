import { useSyncExternalStore } from "react";
import { INutritionPrefs, NutritionPrefs_get, NutritionPrefs_subscribe } from "./prefs";

export function useNutritionPrefs(): INutritionPrefs {
  return useSyncExternalStore(NutritionPrefs_subscribe, NutritionPrefs_get, NutritionPrefs_get);
}
