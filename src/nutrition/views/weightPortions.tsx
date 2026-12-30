import { JSX, useState } from "react";
import { Amount_parse } from "../amounts";
import { ISavedMeal } from "../types";
import { Button, Chip, Field, Heading, NumberField, Row, Stack } from "./ui";

export function WeightPortions(props: {
  meal: ISavedMeal;
  onChange: (change: Partial<ISavedMeal>) => void;
}): JSX.Element {
  const { meal, onChange } = props;
  const [name, setName] = useState("");
  const [grams, setGrams] = useState("");
  const [usual, setUsual] = useState(String(meal.defaultPortion?.grams ?? ""));
  const portions = meal.portions ?? [];
  const amount = Amount_parse(grams);
  const setDefault = (text: string): void => {
    setUsual(text);
    const value = Amount_parse(text);
    onChange({ defaultPortion: value != null && value > 0 ? { grams: value } : undefined });
  };
  const add = (): void => {
    if (amount != null) {
      const others = portions.filter((portion) => portion.name !== name.trim());
      onChange({ portions: [...others, { name: name.trim(), grams: amount }] });
      setName("");
      setGrams("");
    }
  };
  return (
    <>
      <Heading>Weights</Heading>
      <Stack>
        <NumberField
          label="Usual weight in grams"
          name="meal-usual-weight"
          value={usual}
          hint="One tap logs this weight. Leave it empty to be asked."
          onText={setDefault}
        />
        <div className="flex flex-wrap gap-2">
          {portions.map((portion) => (
            <span key={portion.name} className="flex items-center gap-1">
              <Chip name={`weight-${portion.name}`} onClick={() => setDefault(String(portion.grams))}>
                {portion.name}: {portion.grams} g
              </Chip>
              <Button
                name={`weight-remove-${portion.name}`}
                small
                kind="quiet"
                label={`Remove ${portion.name}`}
                onClick={() => onChange({ portions: portions.filter((row) => row !== portion) })}
              >
                ×
              </Button>
            </span>
          ))}
        </div>
        <Row>
          <Field label="Portion name" name="weight-name" value={name} onText={setName} />
          <NumberField label="Grams" name="weight-grams" value={grams} onText={setGrams} />
          <Button name="weight-add" disabled={name.trim() === "" || !((amount ?? 0) > 0)} onClick={add}>
            Add
          </Button>
        </Row>
      </Stack>
    </>
  );
}
