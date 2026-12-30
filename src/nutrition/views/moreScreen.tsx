import type { JSX } from "react";
import { useNutrition } from "./context";
import { CheckInButton } from "./checkInButton";
import { Heading, LinkRow } from "./ui";

export function MoreScreen(): JSX.Element {
  const { go, close } = useNutrition();
  return (
    <div className="pb-8" data-testid="more-screen">
      <CheckInButton />
      <LinkRow
        name="more-usuals"
        title="Usuals"
        detail="One-tap meals and saved portions"
        onClick={() => go({ name: "usuals" })}
      />
      <LinkRow
        name="more-foods"
        title="Foods"
        detail="Your food list and custom foods"
        onClick={() => go({ name: "foods" })}
      />
      <LinkRow name="more-plan" title="Meal plan" onClick={() => go({ name: "plan" })} />
      <Heading>Quick logging</Heading>
      <LinkRow name="more-nfc" title="NFC tags" detail="Tap a tag to log a meal" onClick={() => go({ name: "nfc" })} />
      <LinkRow
        name="more-links"
        title="Links and shortcuts"
        detail="Phone shortcuts, routines and voice assistants"
        onClick={() => go({ name: "links" })}
      />
      <Heading>Settings</Heading>
      <LinkRow name="more-targets" title="Targets and schedule" onClick={() => go({ name: "targets" })} />
      <LinkRow name="more-preferences" title="Preferences" onClick={() => go({ name: "preferences" })} />
      <Heading>Your data</Heading>
      <LinkRow
        name="more-backup"
        title="Backup, export and import"
        detail="Everything stays on this device until you save a file"
        onClick={() => go({ name: "backup" })}
      />
      <LinkRow
        name="more-food-data"
        title="Food data"
        detail="Add USDA and Open Food Facts foods"
        onClick={() => go({ name: "food-data" })}
      />
      <LinkRow
        name="more-deleted"
        title="Deleted items"
        detail="Put back recipes, usuals, foods and tags"
        onClick={() => go({ name: "deleted" })}
      />
      <Heading>Workouts</Heading>
      <LinkRow name="more-close" title="Back to workouts" onClick={close} />
    </div>
  );
}
