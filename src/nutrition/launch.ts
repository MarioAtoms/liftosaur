import { OfflineFork_isEnabled } from "../offlineFork";
import { INutritionLink, Link_parse } from "./links";

declare let __ASSET_BASE__: string;

type IListener = () => void;

let pending: INutritionLink | undefined;
let failedHref: string | undefined;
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
  const link = Link_parse(href, NutritionLaunch_assetBase());
  if (link != null) {
    pending = link;
    holdsModals = true;
    failedHref = undefined;
    setUrl(`${NutritionLaunch_assetBase()}/app/`);
    notify();
  }
  return link;
}

export function NutritionLaunch_hasPending(): boolean {
  return pending != null;
}

export function NutritionLaunch_consume(): INutritionLink | undefined {
  const link = pending;
  if (link != null) {
    pending = undefined;
    notify();
  }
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
  notify();
}

function notify(): void {
  listeners.forEach((listener) => listener());
}

export function NutritionLaunch_subscribe(listener: IListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// The address is cleared before anything is logged, so a reload or the Back button can't log the meal again.
function setUrl(url: string): void {
  window.history.replaceState(window.history.state, "", url);
}

export function NutritionLaunch_failed(): boolean {
  return failedHref != null;
}

export function NutritionLaunch_setFailed(href: string | undefined): void {
  failedHref = href;
  notify();
}

export function NutritionLaunch_retry(): void {
  if (failedHref != null) {
    setUrl(failedHref);
  }
  window.location.reload();
}
