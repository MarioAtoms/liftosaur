import { Component, JSX, lazy, ReactNode, Suspense, useSyncExternalStore } from "react";
import {
  NutritionLaunch_capture,
  NutritionLaunch_failed,
  NutritionLaunch_hasPending,
  NutritionLaunch_holdsModals,
  NutritionLaunch_isAvailable,
  NutritionLaunch_retry,
  NutritionLaunch_setFailed,
  NutritionLaunch_subscribe,
} from "./launch";
import type { IHistoryRecord } from "../types";
import { useNutritionPrefs } from "./usePrefs";
import type { INutritionHost } from "./views/context";

const Root = lazy(() => import("./views/root"));
const HomeCard = lazy(() => import("./views/homeCard"));
const Nudge = lazy(() => import("./views/workoutNudge"));

export function NutritionEntry_start(href: string): void {
  if (!NutritionLaunch_isAvailable()) {
    return;
  }
  const page = document as Document & { prerendering?: boolean };
  if (page.prerendering) {
    // Chrome can load a typed address before the person opens it.
    page.addEventListener("prerenderingchange", () => run(href), { once: true });
  } else {
    run(href);
  }
  window.addEventListener("hashchange", () => run(window.location.href));
}

function run(href: string): void {
  const link = NutritionLaunch_capture(href);
  if (link != null) {
    import("./boot").then((boot) => boot.Boot_run(link)).catch(() => NutritionLaunch_setFailed(href));
  }
}

export function useNutritionPending(): boolean {
  return useSyncExternalStore(NutritionLaunch_subscribe, NutritionLaunch_hasPending, NutritionLaunch_hasPending);
}

export function useNutritionHoldsModals(): boolean {
  return useSyncExternalStore(NutritionLaunch_subscribe, NutritionLaunch_holdsModals, NutritionLaunch_holdsModals);
}

class LoadBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  public state = { failed: false };

  public static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  public render(): ReactNode {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function LoadFailed(props: { nothingLogged?: boolean; onClose: () => void }): JSX.Element {
  return (
    <div className="p-6 text-text-primary" role="alert" data-testid="nutrition-load-failed">
      <p className="font-semibold">Nutrition didn&apos;t load{props.nothingLogged ? ", so nothing was logged" : ""}.</p>
      <p className="mt-1 text-sm">Reload the app. If you are offline, connect once so your phone can keep a copy.</p>
      <div className="mt-4 flex gap-4">
        <button type="button" className="min-h-12 font-semibold text-text-purple" onClick={NutritionLaunch_retry}>
          Reload
        </button>
        <button type="button" className="min-h-12 font-semibold text-text-purple" onClick={props.onClose}>
          Back to workouts
        </button>
      </div>
    </div>
  );
}

export function NutritionScreen(props: { host: INutritionHost }): JSX.Element {
  const failed = useSyncExternalStore(NutritionLaunch_subscribe, NutritionLaunch_failed, NutritionLaunch_failed);
  const close = (): void => {
    NutritionLaunch_setFailed(undefined);
    props.host.close();
  };
  if (failed) {
    return <LoadFailed nothingLogged onClose={close} />;
  }
  return (
    <LoadBoundary fallback={<LoadFailed onClose={close} />}>
      <Suspense
        fallback={
          <p className="p-6 text-text-secondary" role="status">
            Opening nutrition
          </p>
        }
      >
        <Root host={props.host} />
      </Suspense>
    </LoadBoundary>
  );
}

export function NutritionHomeCard(props: { history: IHistoryRecord[]; onOpen: () => void }): JSX.Element | null {
  const { showOnHome } = useNutritionPrefs();
  if (!NutritionLaunch_isAvailable() || !showOnHome) {
    return null;
  }
  return (
    <LoadBoundary fallback={null}>
      <Suspense fallback={null}>
        <HomeCard {...props} />
      </Suspense>
    </LoadBoundary>
  );
}

export function NutritionWorkoutNudge(): JSX.Element | null {
  const { workoutNudge } = useNutritionPrefs();
  if (!NutritionLaunch_isAvailable() || !workoutNudge) {
    return null;
  }
  return (
    <LoadBoundary fallback={null}>
      <Suspense fallback={null}>
        <Nudge />
      </Suspense>
    </LoadBoundary>
  );
}
