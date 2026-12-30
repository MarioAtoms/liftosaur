import { JSX, useEffect } from "react";
import { useNutrition } from "./context";
import { IconCross } from "./icons";
import { IconButton } from "./ui";

export function NoticeBar(): JSX.Element | null {
  const { notice, dismissNotice, data } = useNutrition();
  const id = notice?.id;
  useEffect(() => {
    if (id == null) {
      return undefined;
    }
    const timer = setTimeout(dismissNotice, Math.max(4000, data.settings.confirmMs));
    return () => clearTimeout(timer);
  }, [id]);
  if (notice == null) {
    return null;
  }
  return (
    <div
      role="status"
      data-testid="nutrition-notice"
      className="absolute inset-x-3 bottom-20 z-[60] flex items-center gap-2 rounded-lg bg-background-darkgray py-1 pr-1 pl-4 text-sm text-text-alwayswhite shadow-lg"
    >
      <span className="min-w-0 flex-1 py-2">{notice.text}</span>
      {notice.undo != null && (
        <button
          type="button"
          data-testid="nutrition-undo"
          className="min-h-11 px-3 font-bold underline"
          onClick={() => {
            notice.undo?.();
            dismissNotice();
          }}
        >
          Undo
        </button>
      )}
      <IconButton name="notice-close" label="Dismiss" onClick={dismissNotice} className="text-text-alwayswhite">
        <IconCross size={18} />
      </IconButton>
    </div>
  );
}
