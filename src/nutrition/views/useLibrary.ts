import { useEffect, useSyncExternalStore } from "react";
import { Library_get, Library_load, Library_subscribe } from "../library";
import { IFood } from "../types";
import { useNutrition } from "./context";

export function useLibrary(): IFood[] {
  const { store } = useNutrition();
  useEffect(() => {
    Library_load(store.db);
  }, [store]);
  return useSyncExternalStore(Library_subscribe, Library_get);
}
