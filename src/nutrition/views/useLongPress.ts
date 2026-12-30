import { MouseEvent, useEffect, useRef } from "react";

const HOLD_MS = 500;

export interface ILongPressHandlers {
  onClick: () => void;
  onContextMenu: (event: MouseEvent) => void;
  onPointerDown: () => void;
  onPointerUp: () => void;
  onPointerLeave: () => void;
  onPointerCancel: () => void;
}

// iOS Safari sends no contextmenu event for a held button, so a timer covers it.
export function useLongPress(onTap: () => void, onHold: () => void): ILongPressHandlers {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const held = useRef(false);
  const stop = (): void => clearTimeout(timer.current);
  useEffect(() => stop, []);
  const hold = (): void => {
    stop();
    if (!held.current) {
      held.current = true;
      onHold();
    }
  };
  return {
    onClick: () => {
      if (!held.current) {
        onTap();
      }
      held.current = false;
    },
    onContextMenu: (event) => {
      event.preventDefault();
      hold();
    },
    onPointerDown: () => {
      held.current = false;
      stop();
      timer.current = setTimeout(hold, HOLD_MS);
    },
    onPointerUp: stop,
    onPointerLeave: stop,
    onPointerCancel: stop,
  };
}
