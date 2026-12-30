import { Component, JSX, lazy, ReactNode, Suspense, useSyncExternalStore } from "react";
import {
  NutritionLaunch_capture,
  NutritionLaunch_holdsModals,
  NutritionLaunch_isAvailable,
  NutritionLaunch_releaseModals,
  NutritionLaunch_subscribe,
} from "./launch";
import { useNutritionPrefs } from "./usePrefs";
import type { INutritionHost } from "./views/context";

const Root = lazy(() => import(/* webpackChunkName: "nutrition" */ "./views/root"));
const HomeCard = lazy(() => import(/* webpackChunkName: "nutrition-home" */ "./views/homeCard"));
const Nudge = lazy(() => import(/* webpackChunkName: "nutrition-nudge" */ "./views/workoutNudge"));

export function NutritionEntry_start(href: string): void {
  const link = NutritionLaunch_capture(href);
  if (link == null) {
    return;
  }
  import(/* webpackChunkName: "nutrition" */ "./boot")
    .then((boot) => boot.Boot_run(link))
    .catch(NutritionLaunch_releaseModals);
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

function LoadFailed(props: { onClose: () => void }): JSX.Element {
  return (
    <div className="p-6 text-text-primary" role="alert" data-testid="nutrition-load-failed">
      <p className="font-semibold">Nutrition didn&apos;t load, so nothing was logged.</p>
      <p className="mt-1 text-sm">Reload the app. If you are offline, connect once so your phone can keep a copy.</p>
      <div className="mt-4 flex gap-4">
        <button
          type="button"
          className="min-h-12 font-semibold text-text-purple"
          onClick={() => window.location.reload()}
        >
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
  return (
    <LoadBoundary fallback={<LoadFailed onClose={props.host.close} />}>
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

export function NutritionHomeCard(props: { workoutDays: Set<string>; onOpen: () => void }): JSX.Element | null {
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
