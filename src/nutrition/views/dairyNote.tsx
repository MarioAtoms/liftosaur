import type { JSX } from "react";
import { Swap_dairyIdea } from "../swaps";
import { useNutrition } from "./context";

export function DairyNote(props: { name: string; dairy: boolean }): JSX.Element | null {
  const { data } = useNutrition();
  if (!props.dairy || !data.settings.dairyFreeFirst) {
    return null;
  }
  const idea = Swap_dairyIdea(props.name);
  return (
    <p className="text-sm text-text-secondary" data-testid="dairy-note">
      This contains dairy.{idea != null ? ` The recipe book swaps in: ${idea.instead}.` : ""}
    </p>
  );
}
