import { NutritionLaunch_isAvailable } from "./launch";

const KEY = "strength_honor_nutrition_prefs";

export interface INutritionPrefs {
  showInNav: boolean;
  showOnHome: boolean;
  workoutNudge: boolean;
}

const DEFAULTS: INutritionPrefs = { showInNav: true, showOnHome: true, workoutNudge: false };

const OFF: INutritionPrefs = { showInNav: false, showOnHome: false, workoutNudge: false };

type IListener = () => void;
const listeners = new Set<IListener>();
let cached: INutritionPrefs | undefined;

function read(): INutritionPrefs {
  try {
    return { ...DEFAULTS, ...JSON.parse(window.localStorage.getItem(KEY) ?? "{}") };
  } catch {
    return DEFAULTS;
  }
}

export function NutritionPrefs_get(): INutritionPrefs {
  if (!NutritionLaunch_isAvailable()) {
    return OFF;
  }
  cached = cached ?? read();
  return cached;
}

export function NutritionPrefs_set(change: Partial<INutritionPrefs>): void {
  cached = { ...NutritionPrefs_get(), ...change };
  try {
    window.localStorage.setItem(KEY, JSON.stringify(cached));
  } catch {
    return;
  } finally {
    listeners.forEach((listener) => listener());
  }
}

export function NutritionPrefs_subscribe(listener: IListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
