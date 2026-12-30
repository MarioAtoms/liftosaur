import { JSX, useState } from "react";
import { Portion_label } from "../amounts";
import { Diary_changePortion, Diary_copy, Diary_refreshed, Diary_visibleSections } from "../diary";
import { Meal_needsWeight } from "../foods";
import { LocalDay_isValid } from "../localDay";
import { Nutrients_clean, Nutrients_missing } from "../nutrients";
import { Draft_fromEntry } from "../recipeDraft";
import { NutrientForm_read, NutrientForm_text } from "../nutrientForm";
import { PortionText_parse, PortionText_start, PortionText_units } from "../portionText";
import { ILogEntry, INutritionData } from "../types";
import { useNutrition } from "./context";
import { NutrientGrid } from "./macros";
import { NutrientFields } from "./nutrientFields";
import { Button, Chip, ChipRow, Field, NumberField, Row, Select, Sheet, Stack } from "./ui";

function targetExists(entry: ILogEntry, data: INutritionData): boolean {
  if (entry.kind === "quick" || entry.refId == null) {
    return false;
  }
  const table = entry.kind === "food" ? data.foods : entry.kind === "meal" ? data.meals : data.recipes;
  return table[entry.refId] != null;
}

function unitsFor(entry: ILogEntry, data: INutritionData): { id: string; label: string }[] {
  const own = entry.portion.grams != null ? { id: "g", label: "grams" } : { id: "serving", label: "servings" };
  if (entry.kind !== "recipe" && entry.kind !== "quick" && targetExists(entry, data)) {
    const wantsGrams = entry.kind === "meal" ? Meal_needsWeight(data.meals[entry.refId!]) : own.id === "g";
    return PortionText_units(data, entry.kind, entry.refId!).filter((unit) => (unit.id !== "serving") === wantsGrams);
  }
  return entry.kind === "recipe" && targetExists(entry, data) ? PortionText_units(data, "recipe", entry.refId!) : [own];
}

export function EntrySheet(props: { entry: ILogEntry; onClose: () => void }): JSX.Element {
  const { data, save, go, newId } = useNutrition();
  const { entry } = props;
  const units = unitsFor(entry, data);
  const [start] = useState(() => PortionText_start(units, entry.portion));
  const [amount, setAmount] = useState(start);
  const untouched = amount.text === start.text && amount.unit === start.unit;
  const [sectionId, setSectionId] = useState(entry.sectionId);
  const [date, setDate] = useState(entry.date);
  const [name, setName] = useState(entry.name);
  const [form, setForm] = useState(() => NutrientForm_text(entry.nutrients));
  const quick = entry.kind === "quick";
  const food = entry.kind === "food" && entry.refId != null ? data.foods[entry.refId] : undefined;
  const portion = untouched ? entry.portion : PortionText_parse(amount.text, amount.unit, food);
  const edited = portion != null ? Diary_changePortion(entry, portion, data) : entry;
  const nutrients = quick ? Nutrients_clean(NutrientForm_read(form, entry.nutrients)) : edited.nutrients;
  const next: ILogEntry = {
    ...edited,
    name: quick && name.trim() !== "" ? name.trim() : entry.name,
    nutrients,
    unknown: quick ? Nutrients_missing(nutrients) : edited.unknown,
    sectionId,
    date: LocalDay_isValid(date) ? date : entry.date,
  };
  const refreshed = Diary_refreshed(entry, data);
  const write = async (value: ILogEntry | undefined, text: string, key: string = entry.id): Promise<void> => {
    if (await save([{ store: "logs", key, value }], text)) {
      props.onClose();
    }
  };
  const duplicate = (): Promise<void> => {
    const [copy] = Diary_copy([entry], next.date, newId, Date.now());
    return write({ ...copy, sectionId }, `Added another ${entry.name}`, copy.id);
  };
  return (
    <Sheet title={entry.name} name="entry-sheet" onClose={props.onClose}>
      <Stack>
        {quick ? (
          <>
            <Field label="Name" name="entry-name" value={name} onText={setName} />
            <NutrientFields value={form} onChange={setForm} />
          </>
        ) : (
          <>
            <NumberField
              label={`Amount in ${units.find((unit) => unit.id === amount.unit)?.label ?? "servings"}`}
              name="entry-amount"
              value={amount.text}
              hint={portion == null ? "Enter a number above zero." : `Logged as ${Portion_label(entry.portion)}`}
              onText={(text) => setAmount({ ...amount, text })}
            />
            {units.length > 1 && (
              <ChipRow label="Unit">
                {units.map((unit) => (
                  <Chip
                    key={unit.id}
                    name={`entry-unit-${unit.id}`}
                    selected={unit.id === amount.unit}
                    onClick={() => setAmount({ ...amount, unit: unit.id })}
                  >
                    {unit.label}
                  </Chip>
                ))}
              </ChipRow>
            )}
            <NutrientGrid total={next} />
          </>
        )}
        <Row>
          <Select
            label="Meal"
            name="entry-section"
            value={sectionId}
            options={Diary_visibleSections(data.settings.sections).map((section) => [section.id, section.name])}
            onChange={setSectionId}
          />
          <Field label="Day" name="entry-date" type="date" value={date} onText={setDate} />
        </Row>
        <Button
          name="entry-save"
          kind="primary"
          wide
          disabled={!quick && portion == null}
          onClick={() => write(next, `Updated ${next.name}`)}
        >
          Save changes
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button name="entry-duplicate" small onClick={duplicate}>
            Log again
          </Button>
          {refreshed != null && (
            <Button
              name="entry-refresh"
              small
              onClick={() => write(refreshed, `Updated ${entry.name} to today's values`)}
            >
              Use current values
            </Button>
          )}
          {entry.kind === "recipe" && targetExists(entry, data) && (
            <Button name="entry-open" small onClick={() => go({ name: "recipe", id: entry.refId! })}>
              Open recipe
            </Button>
          )}
          {entry.kind !== "recipe" && (
            <Button
              name="entry-to-recipe"
              small
              onClick={() => go({ name: "recipe-edit", draft: Draft_fromEntry(entry, newId(), data, Date.now()) })}
            >
              Make a recipe from this
            </Button>
          )}
          <Button name="entry-delete" small kind="danger" onClick={() => write(undefined, `Deleted ${entry.name}`)}>
            Delete
          </Button>
        </div>
      </Stack>
    </Sheet>
  );
}
