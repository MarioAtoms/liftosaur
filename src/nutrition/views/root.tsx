import { ComponentType, JSX, useCallback, useEffect, useRef, useState } from "react";
import { IRoute, ITabName, NavStack_depth, NavStack_tab } from "../navStack";
import {
  Route_guard,
  Route_initial,
  Route_listen,
  Session_closed,
  Session_openedByLink,
  Session_store,
} from "../session";
import { INutritionStore } from "../store";
import { NutritionTheme_vars } from "../theme";
import { INutritionHost, NutritionProvider, useNutrition, useStoreData } from "./context";
import { IconCart, IconMore, IconRecipes, IconReport, IconToday } from "./icons";
import { NoticeBar } from "./noticeBar";
import { QuickOverlay } from "./quickOverlay";
import { RouteView, Route_title } from "./routeView";
import { SheetStack_closeTop } from "./sheetStack";
import { SetupScreen } from "./setupScreen";
import { Button, IconButton, Notice, ScreenHeader } from "./ui";
import { LeaveSheet } from "./unsaved";
import { useBrowserBack } from "./useBrowserBack";

const TABS: [ITabName, string, ComponentType<{ size?: number }>][] = [
  ["today", "Today", IconToday],
  ["recipes", "Recipes", IconRecipes],
  ["grocery", "Grocery", IconCart],
  ["reports", "Trends", IconReport],
  ["more", "More", IconMore],
];

export default function NutritionRoot(props: { host: INutritionHost; store?: INutritionStore }): JSX.Element {
  const { host } = props;
  const [store] = useState(() => props.store ?? Session_store());
  const data = useStoreData(store);
  const [failure, setFailure] = useState<string>();
  const [stack, setStack] = useState<IRoute[]>(() => Route_initial() ?? []);
  const open = useCallback(() => {
    setFailure(undefined);
    store.open().catch((error) => setFailure(error instanceof Error ? error.message : String(error)));
  }, [store]);
  useEffect(open, [open]);
  useEffect(() => Route_listen(setStack), []);
  const current = stack.length > 0 ? stack : data != null ? [{ name: data.settings.startScreen } as IRoute] : [];
  const change = useCallback(
    (update: (routes: IRoute[]) => IRoute[]) => {
      const next = update(current);
      if (next.length === 0) {
        host.close();
      } else {
        setStack(next);
      }
    },
    [current, host]
  );
  if (failure != null) {
    return (
      <div className="p-4 text-text-primary" data-testid="nutrition-failed">
        <Notice tone="error">Your food data didn&apos;t open. {failure}</Notice>
        <div className="mt-3 flex gap-2">
          <Button name="nutrition-retry" kind="primary" onClick={open}>
            Try again
          </Button>
          <Button name="nutrition-leave" onClick={host.close}>
            Back to workouts
          </Button>
        </div>
      </div>
    );
  }
  if (data == null || current.length === 0) {
    return (
      <p className="p-6 text-text-secondary" role="status">
        Opening your food log
      </p>
    );
  }
  return (
    <NutritionProvider store={store} data={data} host={host} stack={current} setStack={change}>
      <Frame />
    </NutritionProvider>
  );
}

function Frame(): JSX.Element {
  const { data, store, route, stack, back, close, go, leave, saveSettings } = useNutrition();
  const [skipSetup, setSkipSetup] = useState(
    () => Session_openedByLink() || stack[0].name !== data.settings.startScreen
  );
  const main = useRef<HTMLElement>(null);
  const showSetup = !data.settings.setupDone && !skipSetup;
  const { theme } = data.settings;
  const tab = NavStack_tab(stack);
  const routeKey = JSON.stringify([route.name, "id" in route ? route.id : ""]);
  useBrowserBack(NavStack_depth(stack), () => {
    if (!SheetStack_closeTop()) {
      back();
    }
  });
  useEffect(() => Session_closed, []);
  useEffect(() => Route_guard(leave), [leave]);
  useEffect(() => {
    main.current?.scrollTo?.(0, 0);
  }, [routeKey]);
  const error = store.error();
  return (
    <div
      data-testid="nutrition-root"
      className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background-default text-text-primary"
      style={
        theme === "app"
          ? { paddingTop: "env(safe-area-inset-top)" }
          : { paddingTop: "env(safe-area-inset-top)", colorScheme: theme, ...NutritionTheme_vars(theme) }
      }
    >
      <ScreenHeader
        title={showSetup ? "Set up nutrition" : Route_title(route, data)}
        onBack={stack.length > 1 ? back : undefined}
        right={
          <button
            type="button"
            data-testid="nutrition-close"
            onClick={close}
            className="min-h-12 px-3 text-sm font-semibold text-text-purple"
          >
            Workouts
          </button>
        }
      />
      {error != null && (
        <div className="px-4 pb-2">
          <Notice name="storage-error" tone="error">
            {error} Free some space on your phone, then try again.
          </Notice>
        </div>
      )}
      <main ref={main} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4">
        {showSetup ? (
          <SetupScreen onDone={() => setSkipSetup(true)} />
        ) : (
          <>
            {!data.settings.setupDone && route.name === "today" && (
              <SetupPrompt
                onOpen={() => setSkipSetup(false)}
                onSkip={() => {
                  saveSettings({ setupDone: true });
                }}
              />
            )}
            <RouteView key={routeKey} route={route} />
          </>
        )}
      </main>
      <nav
        aria-label="Nutrition"
        className="flex shrink-0 border-t border-border-neutral bg-background-default pb-[env(safe-area-inset-bottom)]"
      >
        {TABS.map(([name, label, TabIcon]) => (
          <button
            key={name}
            type="button"
            data-testid={`tab-${name}`}
            aria-current={tab === name ? "page" : undefined}
            onClick={() =>
              leave(() => {
                setSkipSetup(true);
                go({ name } as IRoute);
              })
            }
            className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-2xs ${
              tab === name ? "font-semibold text-text-purple" : "text-text-secondary"
            }`}
          >
            <TabIcon size={22} />
            {label}
          </button>
        ))}
      </nav>
      <NoticeBar />
      <QuickOverlay />
      <LeaveSheet />
    </div>
  );
}

function SetupPrompt(props: { onOpen: () => void; onSkip: () => void }): JSX.Element {
  return (
    <div className="mb-3 flex items-center rounded-lg bg-background-neutral pl-3" data-testid="setup-prompt">
      <button type="button" className="min-h-12 flex-1 text-left text-sm font-semibold" onClick={props.onOpen}>
        Set your own targets
      </button>
      <IconButton name="setup-dismiss" label="Skip setup" onClick={props.onSkip}>
        ×
      </IconButton>
    </div>
  );
}
