import {
  createContext,
  JSX,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { INutritionStore } from "../store";
import { INutritionData, INutritionSettings, INutritionWrite } from "../types";
import { IRoute, NavStack_pop, NavStack_push, NavStack_replace, NavStack_same } from "../navStack";
import { Session_newId } from "../session";

export interface INotice {
  id: number;
  text: string;
  undo?: () => Promise<void>;
}

export interface INutritionHost {
  workoutDays: Set<string>;
  startsMonday: boolean;
  close: () => void;
}

export interface INutritionContext {
  data: INutritionData;
  store: INutritionStore;
  host: INutritionHost;
  route: IRoute;
  stack: IRoute[];
  go: (route: IRoute) => void;
  replace: (route: IRoute) => void;
  back: () => void;
  close: () => void;
  leave: (act: () => void) => void;
  unsaved: { current: boolean };
  leaving?: () => void;
  stay: () => void;
  save: (writes: INutritionWrite[], text?: string, options?: { keepStamps: boolean }) => Promise<boolean>;
  saveSettings: (change: Partial<INutritionSettings>, text?: string) => Promise<boolean>;
  notify: (text: string, undo?: () => Promise<void>) => void;
  notice?: INotice;
  dismissNotice: () => void;
  newId: () => string;
}

const Context = createContext<INutritionContext | undefined>(undefined);

export function useNutrition(): INutritionContext {
  const value = useContext(Context);
  if (value == null) {
    throw new Error("useNutrition needs a NutritionProvider");
  }
  return value;
}

export function useStoreData(store: INutritionStore): INutritionData | undefined {
  return useSyncExternalStore(store.subscribe, store.get);
}

export function NutritionProvider(props: {
  store: INutritionStore;
  data: INutritionData;
  host: INutritionHost;
  stack: IRoute[];
  setStack: (update: (stack: IRoute[]) => IRoute[]) => void;
  children: ReactNode;
}): JSX.Element {
  const { store, data, host, stack, setStack, children } = props;
  const [notice, setNotice] = useState<INotice>();
  const serial = useRef(0);
  const unsaved = useRef(false);
  const [leaving, setLeaving] = useState<() => void>();

  const leave = useCallback((act: () => void) => {
    if (!unsaved.current) {
      act();
      return;
    }
    setLeaving(() => () => {
      unsaved.current = false;
      setLeaving(undefined);
      act();
    });
  }, []);

  const notify = useCallback((text: string, undo?: () => Promise<void>) => {
    serial.current += 1;
    setNotice({ id: serial.current, text, undo });
  }, []);

  const save = useCallback(
    async (writes: INutritionWrite[], text?: string, options?: { keepStamps: boolean }): Promise<boolean> => {
      try {
        const undo = await store.commit(writes, options);
        if (text != null) {
          notify(text, async () => {
            await store.commit(undo);
          });
        }
        return true;
      } catch {
        return false;
      }
    },
    [store, notify]
  );

  const saveSettings = useCallback(
    (change: Partial<INutritionSettings>, text?: string) => {
      const value = { ...(store.get() ?? data).settings, ...change };
      return save([{ store: "settings", key: "settings", value }], text);
    },
    [store, data, save]
  );

  const value = useMemo<INutritionContext>(
    () => ({
      data,
      store,
      host,
      stack,
      route: stack[stack.length - 1],
      go: (route) => {
        if (!NavStack_same(stack, route)) {
          leave(() => setStack((current) => NavStack_push(current, route)));
        }
      },
      replace: (route) => setStack((current) => NavStack_replace(current, route)),
      back: () => leave(() => setStack(NavStack_pop)),
      close: () => leave(host.close),
      leave,
      unsaved,
      leaving,
      stay: () => setLeaving(undefined),
      save,
      saveSettings,
      notify,
      notice,
      dismissNotice: () => setNotice(undefined),
      newId: Session_newId,
    }),
    [data, store, host, stack, setStack, save, saveSettings, notify, notice, leave, leaving]
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
