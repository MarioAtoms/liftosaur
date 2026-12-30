import { JSX, useState } from "react";
import { INutritionSettings } from "../types";
import { useNutrition } from "./context";
import { ScheduleFields } from "./scheduleFields";
import { TargetFields } from "./targetFields";
import { Button, Heading, Stack, Toggle } from "./ui";
import { useUnsaved } from "./unsaved";

export function SetupScreen(props: { onDone: () => void }): JSX.Element {
  const { data, host, saveSettings } = useNutrition();
  const [draft, setDraft] = useState<Pick<INutritionSettings, "targets" | "schedule" | "dairyFreeFirst">>(() => ({
    targets: data.settings.targets,
    schedule: data.settings.schedule,
    dairyFreeFirst: data.settings.dairyFreeFirst,
  }));
  const [start] = useState(draft);
  const saved = useUnsaved(JSON.stringify(draft) !== JSON.stringify(start));
  const finish = async (change: Partial<INutritionSettings>): Promise<void> => {
    if (await saveSettings({ ...change, setupDone: true })) {
      saved();
      props.onDone();
    }
  };
  return (
    <div className="pb-8" data-testid="setup-screen">
      <p>
        Set your own targets, or skip this and start logging. Everything you enter stays on this device, and you can
        change it any time under More.
      </p>
      <Heading>Every day targets</Heading>
      <TargetFields
        value={draft.targets.default}
        onChange={(value) => setDraft({ ...draft, targets: { ...draft.targets, default: value } })}
      />
      <Heading>Your week</Heading>
      <p className="mb-2 text-sm text-text-secondary">
        Mark training, walking and rest days if you want different targets for them later.
      </p>
      <ScheduleFields
        value={draft.schedule}
        startsMonday={host.startsMonday}
        onChange={(schedule) => setDraft({ ...draft, schedule })}
      />
      <Toggle
        name="setup-dairy-free"
        label="Show dairy-free foods first"
        checked={draft.dairyFreeFirst}
        onChange={(dairyFreeFirst) => setDraft({ ...draft, dairyFreeFirst })}
      />
      <div className="mt-6">
        <Stack>
          <Button name="setup-save" kind="primary" wide onClick={() => finish(draft)}>
            Save and start
          </Button>
          <Button name="setup-skip" kind="quiet" wide onClick={() => finish({})}>
            Skip for now
          </Button>
        </Stack>
      </div>
    </div>
  );
}
