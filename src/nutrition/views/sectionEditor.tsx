import { JSX, useState } from "react";
import { Section_minute, Section_move, Section_remove, Section_time } from "../sectionEdit";
import { IMealSection } from "../types";
import { useNutrition } from "./context";
import { Button, Field, IconButton, Row, Select, Sheet, Stack, Toggle } from "./ui";

export function SectionEditor(): JSX.Element {
  const { data, saveSettings, newId } = useNutrition();
  const { sections } = data.settings;
  const [editingId, setEditingId] = useState<string>();
  const [name, setName] = useState("");
  const editing = sections.find((section) => section.id === editingId);
  const add = async (): Promise<void> => {
    const section: IMealSection = { id: newId(), name: name.trim(), startMinute: 12 * 60 };
    if (await saveSettings({ sections: [...sections, section] }, `Added ${section.name}`)) {
      setName("");
    }
  };
  return (
    <>
      <ul>
        {sections.map((section, index) => (
          <li key={section.id} className="flex items-center border-b border-border-neutral">
            <button
              type="button"
              data-testid={`section-edit-${section.id}`}
              className="min-h-14 min-w-0 flex-1 text-left"
              onClick={() => setEditingId(section.id)}
            >
              <span className="block">{section.name}</span>
              <span className="block text-xs text-text-secondary">
                {section.hidden ? "Hidden" : `Picked from ${Section_time(section.startMinute)}`}
              </span>
            </button>
            {index > 0 && (
              <IconButton
                name={`section-up-${section.id}`}
                label={`Move ${section.name} up`}
                onClick={() => saveSettings({ sections: Section_move(sections, section.id, -1) })}
              >
                ↑
              </IconButton>
            )}
            {index < sections.length - 1 && (
              <IconButton
                name={`section-down-${section.id}`}
                label={`Move ${section.name} down`}
                onClick={() => saveSettings({ sections: Section_move(sections, section.id, 1) })}
              >
                ↓
              </IconButton>
            )}
          </li>
        ))}
      </ul>
      <div className="mt-3">
        <Row>
          <Field label="New meal of the day" name="section-name" value={name} onText={setName} />
          <Button name="section-add" disabled={name.trim() === ""} onClick={add}>
            Add
          </Button>
        </Row>
      </div>
      {editing != null && <SectionSheet section={editing} onClose={() => setEditingId(undefined)} />}
    </>
  );
}

function SectionSheet(props: { section: IMealSection; onClose: () => void }): JSX.Element {
  const { data, save, saveSettings } = useNutrition();
  const [section, setSection] = useState(props.section);
  const others = data.settings.sections.filter((row) => row.id !== section.id);
  const [moveTo, setMoveTo] = useState(others[0]?.id ?? "");
  const visibleOthers = others.filter((row) => !row.hidden).length;
  const submit = async (): Promise<void> => {
    const sections = data.settings.sections.map((row) => (row.id === section.id ? section : row));
    if (await saveSettings({ sections }, `Saved ${section.name}`)) {
      props.onClose();
    }
  };
  const remove = async (): Promise<void> => {
    if (await save(Section_remove(data, section.id, moveTo, Date.now()), `Removed ${section.name}`)) {
      props.onClose();
    }
  };
  return (
    <Sheet title={props.section.name} name="section-sheet" onClose={props.onClose}>
      <Stack>
        <Field
          label="Name"
          name="section-edit-name"
          value={section.name}
          onText={(name) => setSection({ ...section, name })}
        />
        <Field
          label="Pick this meal from"
          name="section-edit-time"
          type="time"
          value={Section_time(section.startMinute)}
          onText={(time) => setSection({ ...section, startMinute: Section_minute(time) ?? section.startMinute })}
        />
        {visibleOthers > 0 && (
          <Toggle
            name="section-edit-hidden"
            label="Hide it"
            hint="Its past entries still show"
            checked={section.hidden ?? false}
            onChange={(hidden) => setSection({ ...section, hidden })}
          />
        )}
        <Button name="section-save" kind="primary" wide disabled={section.name.trim() === ""} onClick={submit}>
          Save
        </Button>
        {visibleOthers > 0 && (
          <Row>
            <Select
              label="To remove it, move its entries to"
              name="section-move-to"
              value={moveTo}
              options={others.map((row) => [row.id, row.name])}
              onChange={setMoveTo}
            />
            <Button name="section-remove" kind="danger" onClick={remove}>
              Remove
            </Button>
          </Row>
        )}
      </Stack>
    </Sheet>
  );
}
