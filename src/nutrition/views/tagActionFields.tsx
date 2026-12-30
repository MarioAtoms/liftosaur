import { JSX, useState } from "react";
import { Diary_lastPortion, Diary_visibleSections } from "../diary";
import { Meal_compare, Search_foods } from "../foodSearch";
import { Meal_needsWeight, Meal_quickPortion } from "../foods";
import { PortionText_parse, PortionText_start, PortionText_units } from "../portionText";
import { TAG_SCREENS } from "../tagText";
import { ILinkScreen, INutritionData, IPortion, ITagAction, ITargetKind } from "../types";
import { useNutrition } from "./context";
import { NumberField, Row, Select, Stack } from "./ui";

type IChoice = ITargetKind | "repeat-last" | "copy-yesterday" | "open";
type ILogAction = Extract<ITagAction, { type: "log" }>;

const CHOICES: [IChoice, string][] = [
  ["meal", "Log a usual"],
  ["recipe", "Log a recipe"],
  ["food", "Log a food"],
  ["repeat-last", "Log the last item again"],
  ["copy-yesterday", "Copy yesterday"],
  ["open", "Open a screen"],
];

function targets(kind: ITargetKind, data: INutritionData): [string, string][] {
  if (kind === "meal") {
    return Object.values(data.meals)
      .filter((meal) => meal.deletedAt == null)
      .sort(Meal_compare)
      .map((meal) => [meal.id, meal.name]);
  }
  if (kind === "recipe") {
    return Object.values(data.recipes)
      .filter((recipe) => recipe.deletedAt == null && recipe.versionOf == null)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((recipe) => [recipe.id, recipe.name]);
  }
  return Search_foods(Object.values(data.foods), "", { dairyFreeFirst: false, limit: 2000 })
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((food) => [food.id, food.name]);
}

function startPortion(kind: ITargetKind, id: string, data: INutritionData): IPortion | undefined {
  return kind === "meal" ? Meal_quickPortion(data.meals[id]) : Diary_lastPortion(data, kind, id);
}

export function TagActionFields(props: {
  value: ITagAction | undefined;
  onChange: (action: ITagAction | undefined) => void;
}): JSX.Element {
  const { data } = useNutrition();
  const { value, onChange } = props;
  const [choice, setChoice] = useState<IChoice>(
    value == null ? "meal" : value.type === "log" ? value.kind : value.type
  );
  const log = value?.type === "log" ? value : undefined;
  const pick = (next: IChoice): void => {
    setChoice(next);
    if (next === "open") {
      onChange({ type: "open", screen: "today" });
    } else if (next === "repeat-last" || next === "copy-yesterday") {
      onChange({ type: next });
    } else {
      onChange(undefined);
    }
  };
  const isLog = choice === "meal" || choice === "recipe" || choice === "food";
  return (
    <Stack>
      <Select
        label="When I tap it"
        name="tag-action"
        value={choice}
        options={CHOICES}
        onChange={(next) => pick(next as IChoice)}
      />
      {choice === "open" && (
        <Select
          label="Screen"
          name="tag-screen"
          value={value?.type === "open" ? value.screen : "today"}
          options={TAG_SCREENS}
          onChange={(screen) => onChange({ type: "open", screen: screen as ILinkScreen })}
        />
      )}
      {isLog && (
        <Select
          label="What to log"
          name="tag-target"
          value={log?.id ?? ""}
          options={[["", "Choose one"], ...targets(choice, data)]}
          onChange={(id) =>
            onChange(
              id === "" ? undefined : { ...log, type: "log", kind: choice, id, portion: startPortion(choice, id, data) }
            )
          }
        />
      )}
      {log != null && <PortionFields key={`${log.kind}:${log.id}`} value={log} onChange={onChange} />}
    </Stack>
  );
}

function PortionFields(props: { value: ILogAction; onChange: (action: ITagAction) => void }): JSX.Element | null {
  const { data } = useNutrition();
  const { value, onChange } = props;
  const table = value.kind === "food" ? data.foods : value.kind === "meal" ? data.meals : data.recipes;
  const exists = table[value.id] != null;
  const units = exists ? PortionText_units(data, value.kind, value.id) : [];
  const [amount, setAmount] = useState(() => PortionText_start(units, value.portion ?? {}));
  if (!exists) {
    return null;
  }
  const weighed = value.kind === "meal" && Meal_needsWeight(data.meals[value.id]);
  const food = value.kind === "food" ? data.foods[value.id] : undefined;
  const change = (next: { text: string; unit: string }): void => {
    setAmount(next);
    onChange({ ...value, portion: PortionText_parse(next.text, next.unit, food) });
  };
  return (
    <>
      <Row>
        <NumberField
          label="Amount"
          name="tag-amount"
          value={amount.text}
          onText={(text) => change({ ...amount, text })}
        />
        <Select
          label="Unit"
          name="tag-unit"
          value={amount.unit}
          options={units.map((unit) => [unit.id, unit.label])}
          onChange={(unit) => change({ ...amount, unit })}
        />
      </Row>
      {!weighed && value.portion == null && (
        <p className="text-xs text-text-secondary">With no amount here, a tap logs the amount you used last.</p>
      )}
      {weighed && value.portion == null && (
        <p className="text-xs text-text-secondary">With no weight here, the first tap asks for one and remembers it.</p>
      )}
      <Select
        label="Meal"
        name="tag-section"
        value={value.sectionId ?? ""}
        options={[
          ["", "The meal that fits the time"],
          ...Diary_visibleSections(data.settings.sections).map((row): [string, string] => [row.id, row.name]),
        ]}
        onChange={(sectionId) => onChange({ ...value, sectionId: sectionId === "" ? undefined : sectionId })}
      />
    </>
  );
}
