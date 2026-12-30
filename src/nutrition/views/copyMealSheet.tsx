import { JSX, useState } from "react";
import { Diary_copy, Diary_visibleSections } from "../diary";
import { LocalDay_add, LocalDay_isValid } from "../localDay";
import { ILogEntry } from "../types";
import { useNutrition } from "./context";
import { Button, Field, Select, Sheet, Stack } from "./ui";
import { useOneAtATime } from "./useOneAtATime";

export function CopyMealSheet(props: { name: string; entries: ILogEntry[]; onClose: () => void }): JSX.Element {
  const { data, save, newId } = useNutrition();
  const { once, busy } = useOneAtATime();
  const [date, setDate] = useState(() => LocalDay_add(props.entries[0].date, 1));
  const [sectionId, setSectionId] = useState(props.entries[0].sectionId);
  const submit = async (): Promise<void> => {
    const copies = Diary_copy(props.entries, date, newId, Date.now()).map((entry) => ({ ...entry, sectionId }));
    const writes = copies.map((entry) => ({ store: "logs" as const, key: entry.id, value: entry }));
    if (await save(writes, `Copied ${props.name.toLowerCase()} to ${date}`)) {
      props.onClose();
    }
  };
  return (
    <Sheet title={`Copy ${props.name.toLowerCase()}`} name="copy-meal-sheet" onClose={props.onClose}>
      <Stack>
        <Field label="To this day" name="copy-meal-date" type="date" value={date} onText={setDate} />
        <Select
          label="Meal"
          name="copy-meal-section"
          value={sectionId}
          options={Diary_visibleSections(data.settings.sections).map((section) => [section.id, section.name])}
          onChange={setSectionId}
        />
        <Button
          name="copy-meal-submit"
          kind="primary"
          wide
          disabled={busy || !LocalDay_isValid(date)}
          onClick={() => once(submit)}
        >
          Copy
        </Button>
      </Stack>
    </Sheet>
  );
}
