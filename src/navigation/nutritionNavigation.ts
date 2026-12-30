import { CommonActions } from "@react-navigation/native";
import { NutritionLaunch_releaseModals } from "../nutrition/launch";
import { navigationRef } from "./navigationRef";
import { goBack, navigateTo } from "./navigationService";

export function NutritionNavigation_open(): void {
  if (navigationRef.isReady()) {
    navigationRef.dispatch(CommonActions.navigate({ name: "nutrition" }));
  }
}

export function NutritionNavigation_close(): void {
  if (navigationRef.isReady() && navigationRef.canGoBack()) {
    goBack();
  } else {
    navigateTo("main", undefined, { tab: "home" });
  }
  NutritionLaunch_releaseModals();
}
