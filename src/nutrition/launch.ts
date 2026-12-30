import { OfflineFork_isEnabled } from "../offlineFork";
import { INutritionLink, Link_parse } from "./links";

declare let __ASSET_BASE__: string;

type IListener = () => void;

let pending: INutritionLink | undefined;
let holdsModals = false;
const listeners = new Set<IListener>();

export function NutritionLaunch_assetBase(): string {
  return typeof __ASSET_BASE__ !== "undefined" ? __ASSET_BASE__ : "";
}

export function NutritionLaunch_isAvailable(): boolean {
  return OfflineFork_isEnabled() && typeof window !== "undefined" && typeof document !== "undefined";
}

export function NutritionLaunch_capture(href: string): INutritionLink | undefined {
  if (!NutritionLaunch_isAvailable()) {
    return undefined;
  }
  pending = Link_parse(href, NutritionLaunch_assetBase());
  holdsModals = pending != null;
  return pending;
}

export function NutritionLaunch_pending(): INutritionLink | undefined {
  return pending;
}

export function NutritionLaunch_consume(): INutritionLink | undefined {
  const link = pending;
  pending = undefined;
  return link;
}

export function NutritionLaunch_holdsModals(): boolean {
  return holdsModals;
}

export function NutritionLaunch_releaseModals(): void {
  if (!holdsModals) {
    return;
  }
  holdsModals = false;
  listeners.forEach((listener) => listener());
}

export function NutritionLaunch_subscribe(listener: IListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function NutritionLaunch_clearUrl(): void {
  window.history.replaceState(window.history.state, "", `${NutritionLaunch_assetBase()}/app/`);
}
