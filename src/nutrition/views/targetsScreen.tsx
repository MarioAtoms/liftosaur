import { JSX, useState } from "react";
import { Settings_resetGroup } from "../settings";
import { DAY_TYPE_LABELS } from "../targets";
import { IDayTypeId } from "../types";
import { useNutrition } from "./context";
import { ScheduleFields } from "./scheduleFields";
import { TargetFields } from "./targetFields";
import { Button, Chip, ChipRow, Heading, Toggle } from "./ui";

const TYPES: IDayTypeId[] = ["default", "training", "walking", "rest"];

export function TargetsScreen(): JSX.Element {
  const { data, host, saveSettings } = useNutrition();
  const { settings } = data;
  const [type, setType] = useState<IDayTypeId>("default");
  const [version, setVersion] = useState(0);
  const reset = async (): Promise<void> => {
    await saveSettings(Settings_resetGroup(settings, "targets"), "Cleared targets and schedule");
    setVersion(version + 1);
  };
  return (
    <div className="pb-8" data-testid="targets-screen">
      <ChipRow label="Targets for">
        {TYPES.map((row) => (
          <Chip key={row} name={`targets-${row}`} selected={row === type} onClick={() => setType(row)}>
            {DAY_TYPE_LABELS[row]}
          </Chip>
        ))}
      </ChipRow>
      <TargetFields
        key={`${type}-${version}`}
        value={settings.targets[type]}
        fallbackHint={type !== "default"}
        onChange={(value) => saveSettings({ targets: { ...settings.targets, [type]: value } })}
      />
      <Heading>Weekly schedule</Heading>
      <ScheduleFields
        value={settings.schedule}
        startsMonday={host.startsMonday}
        onChange={(schedule) => saveSettings({ schedule })}
      />
      <Toggle
        name="workout-makes-training"
        label="A finished workout makes it a training day"
        hint="You can still pick another type for any day"
        checked={settings.workoutMakesTrainingDay}
        onChange={(workoutMakesTrainingDay) => saveSettings({ workoutMakesTrainingDay })}
      />
      <div className="mt-4">
        <Button name="targets-reset" small onClick={reset}>
          Clear targets and schedule
        </Button>
      </div>
    </div>
  );
}
