import { JSX, useState } from "react";
import { Amount_parse } from "../amounts";
import { EMPTY_RECIPE_FILTER, Search_recipeFacets } from "../foodSearch";
import { IRecipeFilter } from "../types";
import { useNutrition } from "./context";
import { Button, Chip, Field, NumberField, Row, Select, Sheet, Stack, Toggle } from "./ui";

export function FilterSheet(props: {
  filter: IRecipeFilter;
  onChange: (change: Partial<IRecipeFilter>) => void;
  onClose: () => void;
}): JSX.Element {
  const { data, saveSettings, newId } = useNutrition();
  const { filter, onChange } = props;
  const facets = Search_recipeFacets(data);
  const [name, setName] = useState("");
  const [text, setText] = useState({
    minProtein: String(filter.minProtein ?? ""),
    maxCalories: String(filter.maxCalories ?? ""),
    maxMinutes: String(filter.maxMinutes ?? ""),
  });
  const setNumber = (key: keyof typeof text, value: string): void => {
    setText({ ...text, [key]: value });
    onChange({ [key]: Amount_parse(value) });
  };
  const saveFilter = (): void => {
    const saved = { id: newId(), name: name.trim(), filter: { ...filter, query: "" }, sort: data.settings.recipeSort };
    saveSettings({ savedFilters: [...data.settings.savedFilters, saved] }, `Saved the filter ${saved.name}`);
    setName("");
  };
  return (
    <Sheet title="Filters" name="filter-sheet" onClose={props.onClose}>
      <Stack>
        <Select
          label="Cuisine"
          name="filter-cuisine"
          value={filter.cuisine ?? ""}
          options={[["", "Any cuisine"], ...facets.cuisines.map((item): [string, string] => [item, item])]}
          onChange={(value) => onChange({ cuisine: value === "" ? undefined : value })}
        />
        <Row>
          <NumberField
            label="Protein, at least (g)"
            name="filter-protein"
            value={text.minProtein}
            onText={(value) => setNumber("minProtein", value)}
          />
          <NumberField
            label="Calories, at most"
            name="filter-calories"
            value={text.maxCalories}
            onText={(value) => setNumber("maxCalories", value)}
          />
          <NumberField
            label="Minutes, at most"
            name="filter-minutes"
            value={text.maxMinutes}
            onText={(value) => setNumber("maxMinutes", value)}
          />
        </Row>
        <div>
          <p className="mb-1 text-xs text-text-secondary">Tags</p>
          <div className="flex flex-wrap gap-2">
            {facets.tags.map((tag) => {
              const selected = filter.tags.includes(tag);
              const tags = selected ? filter.tags.filter((item) => item !== tag) : [...filter.tags, tag];
              return (
                <Chip key={tag} name={`filter-tag-${tag}`} selected={selected} onClick={() => onChange({ tags })}>
                  {tag}
                </Chip>
              );
            })}
          </div>
        </div>
        <Toggle
          name="filter-archived"
          label="Show archived recipes"
          checked={filter.archived}
          onChange={(archived) => onChange({ archived })}
        />
        <Row>
          <Field label="Save this filter as" name="filter-name" value={name} onText={setName} />
          <Button name="filter-save" disabled={name.trim() === ""} onClick={saveFilter}>
            Save
          </Button>
        </Row>
        {data.settings.savedFilters.map((saved) => (
          <div key={saved.id} className="flex items-center justify-between">
            <span>{saved.name}</span>
            <Button
              name={`filter-delete-${saved.id}`}
              small
              onClick={() =>
                saveSettings(
                  { savedFilters: data.settings.savedFilters.filter((item) => item.id !== saved.id) },
                  `Deleted the filter ${saved.name}`
                )
              }
            >
              Delete
            </Button>
          </div>
        ))}
        <Button
          name="filter-clear"
          onClick={() => {
            setText({ minProtein: "", maxCalories: "", maxMinutes: "" });
            onChange({ ...EMPTY_RECIPE_FILTER, mealType: undefined, cuisine: undefined });
          }}
        >
          Clear all filters
        </Button>
        <Button name="filter-done" kind="primary" wide onClick={props.onClose}>
          Show recipes
        </Button>
      </Stack>
    </Sheet>
  );
}
