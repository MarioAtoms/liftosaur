import { NutritionDb_indexedDb } from "./db";
import { Link_base, INutritionLink } from "./links";
import { NutritionLaunch_assetBase } from "./launch";
import { IRoute, NavStack_forScreen } from "./navStack";
import { IQuickContext, IQuickResult, QuickLog_run, QuickLog_withPortion } from "./quickLog";
import { NutritionPrefs_get, NutritionPrefs_set } from "./prefs";
import { INutritionStore, Store_broadcastChannel, Store_create } from "./store";
import { ILogEntry } from "./types";

type IListener = () => void;

let store: INutritionStore | undefined;

export function Session_store(): INutritionStore {
  if (store == null) {
    store = Store_create(NutritionDb_indexedDb(window.indexedDB), Store_broadcastChannel());
    store.subscribe(mirrorPrefs);
    document.addEventListener("visibilitychange", refresh);
  }
  return store;
}

// A phone can freeze a background window, and then it misses the changes other windows made.
function refresh(): void {
  if (document.visibilityState === "visible" && store?.get() != null) {
    store.reload().catch(() => undefined);
  }
}

// The footer, Home and finish screens read these before the nutrition code has loaded.
function mirrorPrefs(): void {
  const settings = store?.get()?.settings;
  if (settings == null) {
    return;
  }
  const { showInNav, showOnHome, workoutNudge } = settings;
  const prefs = NutritionPrefs_get();
  if (prefs.showInNav !== showInNav || prefs.showOnHome !== showOnHome || prefs.workoutNudge !== workoutNudge) {
    NutritionPrefs_set({ showInNav, showOnHome, workoutNudge });
  }
}

export function Session_newId(): string {
  const bytes = window.crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => (byte % 36).toString(36)).join("");
}

export function Session_base(): string {
  return Link_base(window.location.origin, NutritionLaunch_assetBase());
}

export function Session_quickContext(): IQuickContext {
  return { store: Session_store(), now: () => Date.now(), newId: Session_newId };
}

export interface IQuickState {
  running: boolean;
  result?: IQuickResult;
  error?: string;
  fromLink: boolean;
  serial: number;
}

let quick: IQuickState = { running: false, fromLink: false, serial: 0 };
const quickListeners = new Set<IListener>();

function setQuick(next: Partial<IQuickState>): void {
  quick = { ...quick, ...next, serial: quick.serial + 1 };
  quickListeners.forEach((listener) => listener());
}

export function Quick_get(): IQuickState {
  return quick;
}

export function Quick_subscribe(listener: IListener): () => void {
  quickListeners.add(listener);
  return () => {
    quickListeners.delete(listener);
  };
}

export function Quick_dismiss(): void {
  setQuick({ result: undefined, error: undefined, running: false, fromLink: false });
}

let openedByLink = false;

export function Session_openedByLink(): boolean {
  return openedByLink;
}

export function Session_closed(): void {
  openedByLink = false;
  if (!quick.running) {
    Quick_dismiss();
  }
}

export function Quick_run(link: INutritionLink, via: ILogEntry["via"], fromLink: boolean): Promise<void> {
  openedByLink = openedByLink || fromLink;
  return settle(() => QuickLog_run(link, Session_quickContext(), via), fromLink);
}

export function Quick_runPortion(
  request: Parameters<typeof QuickLog_withPortion>[0],
  choice: Parameters<typeof QuickLog_withPortion>[1]
): Promise<void> {
  return settle(() => QuickLog_withPortion(request, choice, Session_quickContext()), quick.fromLink);
}

async function settle(act: () => Promise<IQuickResult>, fromLink: boolean): Promise<void> {
  setQuick({ running: true, result: undefined, error: undefined, fromLink });
  try {
    const result = await act();
    if (result.type === "open") {
      Route_open(NavStack_forScreen(result.screen, result.id));
      setQuick({ running: false, fromLink: false });
      return;
    }
    vibrate(result);
    setQuick({ running: false, result });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    setQuick({ running: false, error: `Nothing was logged, because this phone didn't save it. ${detail}` });
  }
}

function vibrate(result: IQuickResult): void {
  if (Session_store().get()?.settings.haptics && typeof navigator.vibrate === "function") {
    navigator.vibrate(result.type === "logged" && !result.duplicate ? 60 : [40, 60, 40]);
  }
}

let routeListener: ((stack: IRoute[]) => void) | undefined;
let initialRoute: IRoute[] | undefined;

export function Route_open(stack: IRoute[]): void {
  const listener = routeListener;
  if (listener == null) {
    initialRoute = stack;
  } else if (routeGuard != null) {
    routeGuard(() => listener(stack));
  } else {
    listener(stack);
  }
}

let routeGuard: ((act: () => void) => void) | undefined;

export function Route_guard(guard: (act: () => void) => void): () => void {
  routeGuard = guard;
  return () => {
    routeGuard = undefined;
  };
}

export function Route_listen(listener: (stack: IRoute[]) => void): () => void {
  routeListener = listener;
  if (initialRoute != null) {
    listener(initialRoute);
    initialRoute = undefined;
  }
  return () => {
    routeListener = undefined;
  };
}

export function Route_initial(): IRoute[] | undefined {
  return initialRoute;
}
