import { useEffect, useRef } from "react";
import { SheetStack_count, SheetStack_listen } from "./sheetStack";

interface IMark {
  run: string;
  depth: number;
}

function readDepth(state: unknown, run: string): number {
  const mark = (state as { nutrition?: IMark } | null)?.nutrition;
  return mark?.run === run ? mark.depth : 0;
}

// Chrome skips history entries that a page adds by itself, so each screen and sheet adds its own on the tap that opens it.
export function useBrowserBack(screens: number, onBack: () => void): void {
  const back = useRef(onBack);
  back.current = onBack;
  const wanted = useRef(screens);
  wanted.current = screens;
  const sync = useRef<() => void>(() => undefined);

  useEffect(() => {
    const run = String(Date.now());
    let depth = 0;
    let traveling = false;
    sync.current = () => {
      const goal = wanted.current + SheetStack_count();
      if (traveling || goal === depth) {
        return;
      }
      if (goal < depth) {
        traveling = true;
        window.history.go(goal - depth);
        return;
      }
      while (depth < goal) {
        depth += 1;
        window.history.pushState({ nutrition: { run, depth } }, "", window.location.href);
      }
    };
    const settle = (): void => {
      setTimeout(() => sync.current(), 0);
    };
    const listener = (event: PopStateEvent): void => {
      if (window.location.hash.startsWith("#/nutrition")) {
        return;
      }
      depth = readDepth(event.state, run);
      if (traveling) {
        traveling = false;
      } else {
        back.current();
      }
      settle();
    };
    window.addEventListener("popstate", listener);
    const release = SheetStack_listen(settle);
    sync.current();
    return () => {
      window.removeEventListener("popstate", listener);
      release();
      sync.current = () => undefined;
      if (depth > 0) {
        window.history.go(-depth);
      }
    };
  }, []);

  useEffect(() => sync.current(), [screens]);
}
