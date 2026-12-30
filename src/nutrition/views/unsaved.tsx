import { JSX, useCallback, useEffect } from "react";
import { useNutrition } from "./context";
import { Button, Sheet, Stack } from "./ui";

export function useUnsaved(dirty: boolean): () => void {
  const { unsaved } = useNutrition();
  useEffect(() => {
    unsaved.current = dirty;
    return () => {
      unsaved.current = false;
    };
  }, [dirty, unsaved]);
  return useCallback(() => {
    unsaved.current = false;
  }, [unsaved]);
}

export function LeaveSheet(): JSX.Element | null {
  const { leaving, stay } = useNutrition();
  if (leaving == null) {
    return null;
  }
  return (
    <Sheet title="Leave without saving?" name="leave-sheet" onClose={stay}>
      <Stack>
        <p className="text-sm">Your changes on this screen aren&apos;t saved yet.</p>
        <Button name="leave-stay" kind="primary" wide onClick={stay}>
          Keep editing
        </Button>
        <Button name="leave-discard" kind="danger" wide onClick={leaving}>
          Leave without saving
        </Button>
      </Stack>
    </Sheet>
  );
}
