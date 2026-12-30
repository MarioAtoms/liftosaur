import type { JSX } from "react";
import { CheckIn_url } from "../checkIn";
import { useNutrition } from "./context";
import { Button } from "./ui";

export function CheckInButton(): JSX.Element | null {
  const { data } = useNutrition();
  const url = CheckIn_url(data.settings.checkIn);
  if (url == null) {
    return null;
  }
  return (
    <div className="mb-3">
      <Button name="check-in" wide onClick={() => window.open(url, "_blank", "noopener,noreferrer")}>
        Send a check-in
      </Button>
      <p className="mt-1 text-xs text-text-secondary">
        Opens your check-in link. It carries no food or nutrition data.
      </p>
    </div>
  );
}
