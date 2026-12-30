import { JSX, useState } from "react";
import { Amount_format, Amount_parse } from "../amounts";
import { Diary_sectionAt } from "../diary";
import { LocalDay_of } from "../localDay";
import { Draft_atOwnServings, Draft_differences, Draft_isChanged, Draft_label } from "../recipeDraft";
import {
  Recipe_calculatedPerServing,
  Recipe_displayName,
  Recipe_forLogging,
  Recipe_perServing,
  Recipe_rootId,
  Recipe_scale,
  Recipe_versions,
} from "../recipes";
import { SEED_DISCLAIMER } from "../seed";
import { IRecipe } from "../types";
import { useNutrition } from "./context";
import { NutrientGrid } from "./macros";
import { IngredientList } from "./ingredientList";
import { RecipeActions } from "./recipeActions";
import { FavoriteButton } from "./recipesScreen";
import { Button, Card, Chip, ChipRow, Empty, Heading, NumberField, Row, Stack } from "./ui";
import { useUnsaved } from "./unsaved";
import { useLogFlow } from "./useLogFlow";
import { VersionSheet } from "./versionSheet";

export function RecipeScreen(props: { id: string }): JSX.Element {
  const { data } = useNutrition();
  const root = data.recipes[props.id];
  if (root == null || root.deletedAt != null) {
    return <Empty>This recipe isn&apos;t on this device. It may have been deleted.</Empty>;
  }
  return <RecipeDetail key={root.id} opened={root} />;
}

function RecipeDetail(props: { opened: IRecipe }): JSX.Element {
  const { data, go, back, save } = useNutrition();
  const [chosenId, setChosenId] = useState<string>();
  const used = Recipe_forLogging(props.opened, data.recipes);
  const chosen = chosenId != null ? data.recipes[chosenId] : undefined;
  const recipe = chosen != null && chosen.deletedAt == null ? chosen : used;
  const original = data.recipes[Recipe_rootId(recipe)];
  const root = original != null && original.deletedAt == null ? original : recipe;
  const [draft, setDraft] = useState<IRecipe>();
  const [servingsText, setServingsText] = useState("");
  const [versionSheet, setVersionSheet] = useState(false);
  useUnsaved(draft != null);
  const now = Date.now();
  const flow = useLogFlow({ date: LocalDay_of(now), sectionId: Diary_sectionAt(data.settings.sections, now) });
  const servings = Amount_parse(servingsText) ?? recipe.servings;
  const current = draft ?? recipe;
  const shown = Recipe_scale(current, servings);
  const versions = Recipe_versions(root, data.recipes);
  const total = Recipe_perServing(current, data.foods);
  const pick = (id: string): void => {
    setChosenId(id);
    setDraft(undefined);
    setServingsText("");
  };
  const logDraft = (): void => {
    const changed = { ...draft!, versionName: "changed once" };
    flow.choose({ kind: "recipe", id: recipe.id, recipe: changed }, { servings: 1 });
  };
  const deleted = (): void => {
    if (root.id === recipe.id) {
      back();
    } else {
      setChosenId(root.id);
    }
  };
  return (
    <div className="pb-8" data-testid="recipe-detail">
      {recipe.photo != null && (
        <img src={recipe.photo} alt={recipe.name} className="mb-3 h-44 w-full rounded-2xl object-cover" />
      )}
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h2 className="text-xl font-bold">{Recipe_displayName(recipe)}</h2>
          <p className="text-sm text-text-secondary">
            {[recipe.cuisine, recipe.time, recipe.mealTypes.join(", ")].filter(Boolean).join(" · ")}
          </p>
        </div>
        <FavoriteButton
          recipe={root}
          onToggle={(value) => save([{ store: "recipes", key: root.id, value, keepStamp: true }])}
        />
      </div>
      {versions.length > 1 && <Versions versions={versions} recipe={recipe} root={root} onPick={pick} />}
      <Card name="recipe-macros">
        <p className="mb-2 text-xs text-text-secondary">
          Per serving, {current.override != null ? "set by hand" : "estimated"}
          {draft != null ? ", with your changes" : ""}
        </p>
        <NutrientGrid total={total} />
        {current.override != null && (
          <button
            type="button"
            data-testid="clear-override"
            className="mt-1 min-h-11 text-sm font-semibold text-text-purple"
            onClick={() => setDraft({ ...current, override: undefined })}
          >
            Use the calculated {Math.round(Recipe_calculatedPerServing(current, data.foods).nutrients.calories ?? 0)}{" "}
            kcal
          </button>
        )}
      </Card>
      {draft == null ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button
            name="recipe-log"
            kind="primary"
            onClick={() => flow.choose({ kind: "recipe", id: recipe.id, recipe })}
          >
            Log
          </Button>
          <Button name="recipe-cook" onClick={() => go({ name: "cook", id: recipe.id, servings })}>
            Cook
          </Button>
        </div>
      ) : (
        <div className="mt-3">
          <Stack>
            <Row>
              <Button name="log-once" kind="primary" wide onClick={logDraft}>
                Log once with changes
              </Button>
              <Button name="save-version" wide onClick={() => setVersionSheet(true)}>
                Save as my version
              </Button>
            </Row>
            <Button name="discard-changes" kind="quiet" onClick={() => setDraft(undefined)}>
              Undo my changes
            </Button>
          </Stack>
        </div>
      )}
      <Heading>Ingredients</Heading>
      <div className="flex items-end gap-2">
        <NumberField
          label="Servings to make"
          name="recipe-servings"
          value={servingsText === "" ? Amount_format(recipe.servings) : servingsText}
          onText={setServingsText}
        />
        {[0.5, 1, 2].map((factor) => (
          <Button
            key={factor}
            name={`scale-${factor}`}
            kind="quiet"
            onClick={() => setServingsText(Amount_format(recipe.servings * factor))}
          >
            {factor === 0.5 ? "½×" : `${factor}×`}
          </Button>
        ))}
      </div>
      <IngredientList recipe={shown} onChange={(next) => setDraft(Draft_atOwnServings(current, shown, next))} />
      <Heading>Steps</Heading>
      <ol className="list-decimal space-y-3 pl-5">
        {recipe.steps.map((step, index) => (
          <li key={index}>{step}</li>
        ))}
      </ol>
      {recipe.steps.length === 0 && <p className="text-sm text-text-secondary">No steps written.</p>}
      {recipe.notes !== "" && (
        <>
          <Heading>Notes</Heading>
          <p className="whitespace-pre-line">{recipe.notes}</p>
        </>
      )}
      {recipe.sharingNotes != null && recipe.sharingNotes !== "" && (
        <>
          <Heading>When sharing</Heading>
          <p className="whitespace-pre-line">{recipe.sharingNotes}</p>
        </>
      )}
      {recipe.tags.length > 0 && <p className="mt-4 text-sm text-text-secondary">Tags: {recipe.tags.join(", ")}</p>}
      <Source recipe={recipe} />
      <RecipeActions recipe={recipe} changed={Draft_isChanged(recipe)} onDeleted={deleted} />
      <p className="mt-6 text-xs text-text-secondary">{SEED_DISCLAIMER}</p>
      {flow.element}
      {versionSheet && draft != null && (
        <VersionSheet
          draft={draft}
          onSaved={(id) => {
            setVersionSheet(false);
            pick(id);
          }}
          onClose={() => setVersionSheet(false)}
        />
      )}
    </div>
  );
}

function Versions(props: {
  versions: IRecipe[];
  recipe: IRecipe;
  root: IRecipe;
  onPick: (id: string) => void;
}): JSX.Element {
  const { data, save } = useNutrition();
  const { versions, recipe, root, onPick } = props;
  const [comparing, setComparing] = useState(false);
  const defaultId = Recipe_forLogging(root, data.recipes).id;
  const isDefault = recipe.id === defaultId;
  const setDefault = (): void => {
    const value = { ...root, defaultVersionId: recipe.id === root.id ? undefined : recipe.id, updatedAt: Date.now() };
    save([{ store: "recipes", key: root.id, value }], `${Draft_label(recipe)} is now the one you log`);
  };
  return (
    <div className="my-2">
      <ChipRow label="Versions">
        {versions.map((version) => (
          <Chip
            key={version.id}
            name={`version-${version.id}`}
            selected={version.id === recipe.id}
            onClick={() => onPick(version.id)}
          >
            {Draft_label(version)}
            {version.id === defaultId ? " (default)" : ""}
          </Chip>
        ))}
      </ChipRow>
      <div className="flex gap-2">
        {!isDefault && root.versionOf == null && (
          <Button name="version-default" small onClick={setDefault}>
            Log this one by default
          </Button>
        )}
        {recipe.id !== root.id && (
          <Button name="version-compare" small onClick={() => setComparing(!comparing)}>
            {comparing ? "Hide comparison" : "Compare with original"}
          </Button>
        )}
      </div>
      {comparing && recipe.id !== root.id && <Comparison root={root} recipe={recipe} />}
    </div>
  );
}

function Comparison(props: { root: IRecipe; recipe: IRecipe }): JSX.Element {
  const { data } = useNutrition();
  const { removed, added } = Draft_differences(props.root, props.recipe);
  return (
    <div className="mt-2 rounded-lg bg-background-neutral p-3 text-sm" data-testid="version-comparison">
      <p className="font-semibold">Original, per serving</p>
      <NutrientGrid total={Recipe_perServing(props.root, data.foods)} />
      {removed.length > 0 && <p className="mt-2">Only in the original: {removed.join("; ")}</p>}
      {added.length > 0 && <p className="mt-2">Only in this version: {added.join("; ")}</p>}
      {removed.length + added.length === 0 && <p className="mt-2">The ingredients are the same.</p>}
    </div>
  );
}

function Source(props: { recipe: IRecipe }): JSX.Element | null {
  const { source } = props.recipe;
  if (source == null || (source.title == null && source.publisher == null)) {
    return null;
  }
  const label = [source.title, source.publisher].filter(Boolean).join(", ");
  const safe = source.url != null && /^https?:\/\//.test(source.url);
  return (
    <p className="mt-2 text-sm text-text-secondary">
      Source:{" "}
      {safe ? (
        <a className="text-text-link underline" href={source.url} target="_blank" rel="noreferrer">
          {label}
        </a>
      ) : (
        label
      )}
    </p>
  );
}
