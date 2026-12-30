import { JSX, useState } from "react";
import { Draft_versionWrites } from "../recipeDraft";
import { IRecipe } from "../types";
import { useNutrition } from "./context";
import { Button, Field, Sheet, Stack, Toggle } from "./ui";

export function VersionSheet(props: {
  draft: IRecipe;
  onSaved: (id: string) => void;
  onClose: () => void;
}): JSX.Element {
  const { data, save, newId } = useNutrition();
  const [name, setName] = useState("My version");
  const [makeDefault, setMakeDefault] = useState(true);
  const lostWeight = data.recipes[props.draft.id]?.cookedGrams != null && props.draft.cookedGrams == null;
  const submit = async (): Promise<void> => {
    const id = newId();
    const writes = Draft_versionWrites(data, props.draft, { id, name: name.trim(), makeDefault }, Date.now());
    if (await save(writes, `Saved ${name.trim()}`)) {
      props.onSaved(id);
    }
  };
  return (
    <Sheet title="Save as my version" name="version-sheet" onClose={props.onClose}>
      <Stack>
        <p className="text-sm text-text-secondary">The original recipe stays as it is.</p>
        {lostWeight && (
          <p className="text-sm">
            The ingredients weigh something else now. To log this version by its cooked weight, weigh the cooked batch
            and enter it with Edit. Until then, tags and links that use the cooked weight ask for an amount.
          </p>
        )}
        <Field label="Version name" name="version-name" value={name} onText={setName} />
        <Toggle
          name="version-make-default"
          label="Use this version when I log the recipe"
          checked={makeDefault}
          onChange={setMakeDefault}
        />
        <Button name="version-save" kind="primary" wide disabled={name.trim() === ""} onClick={submit}>
          Save version
        </Button>
      </Stack>
    </Sheet>
  );
}
