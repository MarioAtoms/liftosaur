import { JSX, useState } from "react";
import { Diary_quickAdd, Diary_visibleSections } from "../diary";
import { Log_time } from "../logging";
import { NutrientForm_read, NutrientForm_text } from "../nutrientForm";
import { useNutrition } from "./context";
import { NutrientFields } from "./nutrientFields";
import { Button, Field, Select, Sheet, Stack } from "./ui";
import { useOneAtATime } from "./useOneAtATime";

export function QuickAddSheet(props: { date: string; sectionId: string; onClose: () => void }): JSX.Element {
  const { data, save, newId } = useNutrition();
  const { once } = useOneAtATime();
  const [name, setName] = useState("");
  const [form, setForm] = useState(() => NutrientForm_text({}));
  const [sectionId, setSectionId] = useState(props.sectionId);
  const nutrients = NutrientForm_read(form);
  const submit = async (): Promise<void> => {
    const now = Log_time(props.date, Date.now());
    const entry = Diary_quickAdd({ name, nutrients, sectionId, date: props.date }, newId(), now);
    if (await save([{ store: "logs", key: entry.id, value: entry }], `Logged ${entry.name}`)) {
      props.onClose();
    }
  };
  return (
    <Sheet title="Quick add" name="quick-add-sheet" onClose={props.onClose}>
      <Stack>
        <Field label="Name (optional)" name="quick-name" value={name} onText={setName} />
        <NutrientFields value={form} onChange={setForm} />
        <Select
          label="Meal"
          name="quick-section"
          value={sectionId}
          options={Diary_visibleSections(data.settings.sections).map((section) => [section.id, section.name])}
          onChange={setSectionId}
        />
        <Button
          name="quick-submit"
          kind="primary"
          wide
          disabled={Object.keys(nutrients).length === 0}
          onClick={() => once(submit)}
        >
          Log it
        </Button>
      </Stack>
    </Sheet>
  );
}
