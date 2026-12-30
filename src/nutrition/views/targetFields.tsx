import { JSX, useState } from "react";
import { NUTRIENT_LABELS, Nutrients_unit } from "../nutrients";
import { Target_parse, Target_startingCarbsAndFat } from "../targets";
import { INutrientKey, ITargets } from "../types";
import { Button, Field } from "./ui";

const ORDER: INutrientKey[] = ["protein", "calories", "carbs", "fat", "fiber", "satFat"];
type IText = Record<string, string>;

function textFrom(targets: ITargets): IText {
  const text: IText = {};
  for (const key of ORDER) {
    text[`${key}-min`] = String(targets[key]?.min ?? "");
    text[`${key}-max`] = String(targets[key]?.max ?? "");
  }
  return text;
}

export function TargetFields(props: {
  value: ITargets;
  onChange: (value: ITargets) => void;
  fallbackHint?: boolean;
}): JSX.Element {
  const [text, setText] = useState(() => textFrom(props.value));
  const change = (key: INutrientKey, side: "min" | "max", value: string): void => {
    const next = { ...text, [`${key}-${side}`]: value };
    setText(next);
    props.onChange({ ...props.value, [key]: Target_parse(next[`${key}-min`], next[`${key}-max`]) });
  };
  const suggestion = Target_startingCarbsAndFat(props.value);
  return (
    <div>
      {ORDER.map((key) => (
        <div key={key} className="flex items-end gap-2 py-1">
          <span className="w-28 shrink-0 pb-3 text-sm">
            {NUTRIENT_LABELS[key]} ({Nutrients_unit(key)})
          </span>
          {(["min", "max"] as const).map((side) => (
            <Field
              key={side}
              label={side === "min" ? "At least" : "At most"}
              name={`target-${key}-${side}`}
              aria-label={`${NUTRIENT_LABELS[key]}, ${side === "min" ? "at least" : "at most"}`}
              inputMode="decimal"
              value={text[`${key}-${side}`]}
              onText={(value) => change(key, side, value)}
            />
          ))}
        </div>
      ))}
      <p className="text-xs text-text-secondary">
        {props.fallbackHint
          ? "Empty boxes use your Every day targets."
          : "Leave a box empty for no limit. With no targets, the app only tracks."}
      </p>
      {suggestion != null && props.value.carbs == null && props.value.fat == null && (
        <div className="mt-2">
          <Button
            name="target-suggest"
            small
            onClick={() => {
              const next = { ...props.value, ...suggestion };
              setText(textFrom(next));
              props.onChange(next);
            }}
          >
            Fill carbs and fat from calories and protein
          </Button>
          <p className="mt-1 text-xs text-text-secondary">
            Puts 28% of the calories into fat and the rest into carbs. Change them as you like.
          </p>
        </div>
      )}
    </div>
  );
}
