import { JSX, useMemo, useState } from "react";
import { Portion_label } from "../amounts";
import { Target_containsDairy } from "../foods";
import { Diary_total, Diary_visibleSections } from "../diary";
import { PortionText_parse, PortionText_start, PortionText_step, PortionText_units } from "../portionText";
import { IPortion, IRecipe, ITargetKind } from "../types";
import { useNutrition } from "./context";
import { DairyNote } from "./dairyNote";
import { NutrientGrid } from "./macros";
import { Button, Chip, ChipRow, NumberField, Row, Select, Sheet, Stack, Toggle } from "./ui";

export interface IPortionChoice {
  portion: IPortion;
  sectionId: string;
  saveAs?: string;
  makeUsual?: boolean;
}

interface IProps {
  kind: ITargetKind;
  id: string;
  recipe?: IRecipe;
  title: string;
  start: IPortion;
  sectionId: string;
  action: string;
  onSubmit: (choice: IPortionChoice) => void;
  onClose: () => void;
}

export function PortionSheet(props: IProps): JSX.Element {
  const { data } = useNutrition();
  const units = useMemo(
    () => PortionText_units(data, props.kind, props.id, props.recipe),
    [data, props.kind, props.id, props.recipe]
  );
  const [amount, setAmount] = useState(() => PortionText_start(units, props.start));
  const [sectionId, setSectionId] = useState(props.sectionId);
  const [saveAs, setSaveAs] = useState("");
  const [makeUsual, setMakeUsual] = useState(false);
  const food = props.kind === "food" ? data.foods[props.id] : undefined;
  const meal = props.kind === "meal" ? data.meals[props.id] : undefined;
  const portion = PortionText_parse(amount.text, amount.unit, food);
  const total = portion != null ? Diary_total(data, props.kind, props.id, portion, props.recipe) : undefined;
  const usual = meal?.defaultPortion?.grams;
  const weighed = props.kind === "meal" && units[0].id === "g";
  const submit = (): void => {
    if (portion != null) {
      props.onSubmit({ portion, sectionId, saveAs: saveAs.trim() === "" ? undefined : saveAs.trim(), makeUsual });
    }
  };
  return (
    <Sheet title={props.title} name="portion-sheet" onClose={props.onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <Stack>
          {weighed && (
            <p className="text-sm text-text-secondary">
              {usual == null
                ? "Enter the cooked weight. The app remembers it for one-tap logging next time."
                : `One tap logs ${Portion_label({ grams: usual })}. This time you can log another weight.`}
            </p>
          )}
          <Row>
            <NumberField
              label="Amount"
              name="portion-amount"
              value={amount.text}
              autoFocus={amount.text === ""}
              onText={(text) => setAmount({ ...amount, text })}
            />
            <Button
              name="portion-less"
              label="Less"
              kind="quiet"
              onClick={() => setAmount({ ...amount, text: PortionText_step(amount.text, amount.unit, -1) })}
            >
              −
            </Button>
            <Button
              name="portion-more"
              label="More"
              kind="quiet"
              onClick={() => setAmount({ ...amount, text: PortionText_step(amount.text, amount.unit, 1) })}
            >
              +
            </Button>
          </Row>
          {units.length > 1 && (
            <ChipRow label="Unit">
              {units.map((unit) => (
                <Chip
                  key={unit.id}
                  name={`portion-unit-${unit.id}`}
                  selected={unit.id === amount.unit}
                  onClick={() => setAmount({ ...amount, unit: unit.id })}
                >
                  {unit.label}
                </Chip>
              ))}
            </ChipRow>
          )}
          {meal?.portions != null && meal.portions.length > 0 && (
            <ChipRow label="Saved portions">
              {meal.portions.map((saved) => (
                <Chip
                  key={saved.name}
                  name={`portion-saved-${saved.name}`}
                  onClick={() => setAmount(PortionText_start(units, { grams: saved.grams }))}
                >
                  {saved.name}: {saved.grams} g
                </Chip>
              ))}
            </ChipRow>
          )}
          <Select
            label="Meal"
            name="portion-section"
            value={sectionId}
            options={Diary_visibleSections(data.settings.sections).map((section) => [section.id, section.name])}
            onChange={setSectionId}
          />
          {weighed && (
            <Row>
              <PortionName value={saveAs} onText={setSaveAs} />
            </Row>
          )}
          {weighed && usual != null && (
            <Toggle
              name="portion-make-usual"
              label="Make this my usual weight"
              checked={makeUsual}
              onChange={setMakeUsual}
            />
          )}
          <DairyNote name={props.title} dairy={Target_containsDairy(props.kind, props.id, data)} />
          {total != null && <NutrientGrid total={total} />}
          <Button name="portion-submit" kind="primary" wide disabled={portion == null} onClick={submit}>
            {props.action}
          </Button>
        </Stack>
      </form>
    </Sheet>
  );
}

function PortionName(props: { value: string; onText: (value: string) => void }): JSX.Element {
  return (
    <div className="flex-1">
      <label className="block text-xs text-text-secondary">
        Save this weight as a named portion (optional)
        <input
          data-testid="portion-save-as"
          value={props.value}
          placeholder="Bowl"
          onChange={(event) => props.onText(event.target.value)}
          className="mt-1 min-h-12 w-full rounded-lg border border-form-inputstroke bg-form-inputbg px-3 text-base text-text-primary"
        />
      </label>
    </div>
  );
}
