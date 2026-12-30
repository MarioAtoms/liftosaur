import { JSX, useDeferredValue, useState } from "react";
import {
  Diary_copy,
  Diary_lastPortion,
  Diary_recent,
  Diary_refreshed,
  Diary_total,
  Diary_visibleSections,
  Food_usualPortion,
} from "../diary";
import { EMPTY_RECIPE_FILTER, Search_foods, Search_meals, Search_recipes } from "../foodSearch";
import { LocalDay_label } from "../localDay";
import { Log_time } from "../logging";
import { Food_defaultPortion, Food_forPortion, Meal_quickPortion } from "../foods";
import { Portion_label } from "../amounts";
import { Recipe_displayName } from "../recipes";
import { IFood, ILogEntry, INutritionTotal, IPortion, IRecipe, ITargetKind } from "../types";
import { BarcodeSheet } from "./barcodeSheet";
import { useNutrition } from "./context";
import { IconBarcode, IconPlus } from "./icons";
import { MacroLine } from "./macros";
import { QuickAddSheet } from "./quickAddSheet";
import { Button, Chip, ChipRow, Empty, Field, Heading, IconButton } from "./ui";
import { useLibrary } from "./useLibrary";
import { useLogFlow } from "./useLogFlow";
import { useOneAtATime } from "./useOneAtATime";
import { useToday } from "./useToday";

type IAddTab = "all" | "recents" | "usuals" | "recipes" | "foods";
const TABS: [IAddTab, string][] = [
  ["all", "All"],
  ["recents", "Recent"],
  ["usuals", "Usuals"],
  ["recipes", "Recipes"],
  ["foods", "Foods"],
];

interface IRow {
  kind: ITargetKind;
  id: string;
  recipe?: IRecipe;
  name: string;
  detail: string;
  total?: INutritionTotal;
  portion?: IPortion;
  imported?: IFood;
  copyOf?: ILogEntry;
}

export function AddScreen(props: { date: string; sectionId: string }): JSX.Element {
  const { data, go, save, newId } = useNutrition();
  const today = useToday();
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<IAddTab>("all");
  const [sectionId, setSectionId] = useState(props.sectionId);
  const [sheet, setSheet] = useState<"quick" | "barcode">();
  const flow = useLogFlow({ date: props.date, sectionId });
  const search = useDeferredValue(query);
  const { recents, meals, recipes, foods } = useResults(search, tab);
  const { once } = useOneAtATime();
  const copy = async (entry: ILogEntry): Promise<void> => {
    const now = Log_time(props.date, Date.now());
    const [value] = Diary_copy([entry], props.date, newId, now);
    await save([{ store: "logs", key: value.id, value: { ...value, sectionId } }], `Logged ${value.name}`);
  };
  const open = async (row: IRow): Promise<void> => {
    if (row.copyOf != null) {
      await once(() => copy(row.copyOf!));
      return;
    }
    if (row.imported != null && !(await save([{ store: "foods", key: row.id, value: row.imported }]))) {
      return;
    }
    flow.choose({ kind: row.kind, id: row.id, recipe: row.recipe }, row.portion);
  };
  const oneTap = (row: IRow): Promise<void> =>
    row.imported != null || row.copyOf != null
      ? open(row)
      : flow.log({ kind: row.kind, id: row.id, recipe: row.recipe }, row.portion);
  const empty = recents.length + meals.length + recipes.length + foods.length === 0;
  return (
    <div className="pb-8">
      <p className="text-sm text-text-secondary">{LocalDay_label(props.date, today)}</p>
      <ChipRow label="Meal">
        {Diary_visibleSections(data.settings.sections).map((section) => (
          <Chip
            key={section.id}
            name={`add-section-${section.id}`}
            selected={section.id === sectionId}
            onClick={() => setSectionId(section.id)}
          >
            {section.name}
          </Chip>
        ))}
      </ChipRow>
      <div className="mt-2 flex items-end gap-1">
        <Field
          label="Search foods, recipes and usuals"
          hideLabel
          name="add-search"
          type="search"
          placeholder="Search foods, recipes and usuals"
          value={query}
          onText={setQuery}
        />
        <IconButton name="add-barcode" label="Scan or type a barcode" onClick={() => setSheet("barcode")}>
          <IconBarcode />
        </IconButton>
      </div>
      <ChipRow label="Show">
        {TABS.map(([id, label]) => (
          <Chip key={id} name={`add-tab-${id}`} selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </Chip>
        ))}
      </ChipRow>
      <div className="mt-3 flex gap-2">
        <Button name="quick-add" onClick={() => setSheet("quick")}>
          Quick add
        </Button>
        <Button name="new-food" onClick={() => go({ name: "food-edit" })}>
          New food
        </Button>
      </div>
      <Results title="Recent" rows={recents} onOpen={open} onLog={oneTap} />
      <Results title="Usuals" rows={meals} onOpen={open} onLog={oneTap} />
      <Results title="Recipes" rows={recipes} onOpen={open} onLog={oneTap} />
      <Results title="Foods" rows={foods} onOpen={open} onLog={oneTap} />
      {empty && <Empty>Nothing matches. Try fewer words, or add it as a new food.</Empty>}
      {flow.element}
      {sheet === "quick" && (
        <QuickAddSheet date={props.date} sectionId={sectionId} onClose={() => setSheet(undefined)} />
      )}
      {sheet === "barcode" && (
        <BarcodeSheet
          onFood={(food) => {
            setSheet(undefined);
            flow.choose({ kind: "food", id: food.id }, Food_defaultPortion(food));
          }}
          onClose={() => setSheet(undefined)}
        />
      )}
    </div>
  );
}

function useResults(query: string, tab: IAddTab): Record<"recents" | "meals" | "recipes" | "foods", IRow[]> {
  const { data } = useNutrition();
  const library = useLibrary();
  const searching = query.trim() !== "";
  const wants = (name: IAddTab): boolean => tab === name || tab === "all";
  const limit = tab === "all" ? 6 : 60;
  const everyRecent = Diary_recent(data, Infinity);
  const recentEntries = wants("recents") && (!searching || tab === "recents") ? everyRecent.slice(0, 60) : [];
  const lastFoods = new Map(everyRecent.filter((entry) => entry.kind === "food").map((entry) => [entry.refId, entry]));
  const text = query.trim().toLowerCase();
  const wantsFoods = wants("foods") && (searching || tab === "foods");
  const search = { dairyFreeFirst: data.settings.dairyFreeFirst, limit };
  const own = wantsFoods ? Search_foods(Object.values(data.foods), query, search) : [];
  const imported =
    wantsFoods && searching && own.length < limit
      ? Search_foods(
          library.filter((food) => data.foods[food.id] == null),
          query,
          { ...search, limit: limit - own.length }
        )
      : [];
  return {
    recents: recentEntries
      .filter((entry) => entry.name.toLowerCase().includes(text))
      .filter((entry) => isUsable(entry, data))
      .slice(0, limit)
      .map((entry) => ({
        kind: entry.kind as ITargetKind,
        id: entry.refId!,
        recipe: entry.kind === "recipe" ? data.recipes[entry.refId!] : undefined,
        name: entry.name,
        detail: Portion_label(entry.portion),
        total: Diary_refreshed(entry, data) ?? entry,
        portion: entry.portion,
        copyOf: entry.adjusted ? entry : undefined,
      })),
    meals: (wants("usuals") ? Search_meals(Object.values(data.meals), query) : []).slice(0, limit).map((meal) => {
      const portion = Meal_quickPortion(meal);
      const total = portion != null ? Diary_total(data, "meal", meal.id, portion) : undefined;
      return { kind: "meal", id: meal.id, name: meal.name, detail: portion ? Portion_label(portion) : "", total };
    }),
    recipes: (wants("recipes") && (searching || tab === "recipes")
      ? Search_recipes(data, { ...EMPTY_RECIPE_FILTER, query }, data.settings.recipeSort)
      : []
    )
      .slice(0, limit)
      .map((recipe) => {
        const portion = Diary_lastPortion(data, "recipe", recipe.id);
        const total = Diary_total(data, "recipe", recipe.id, portion);
        const name = Recipe_displayName(recipe);
        return { kind: "recipe", id: recipe.id, name, detail: Portion_label(portion), total, portion };
      }),
    foods: [
      ...own.map((food) => foodRow(food, Food_usualPortion(food, lastFoods.get(food.id)))),
      ...imported.map((food) => ({ ...foodRow(food, Food_defaultPortion(food)), imported: food })),
    ],
  };
}

function foodRow(food: IFood, portion: IPortion): IRow {
  return {
    kind: "food",
    id: food.id,
    name: food.name,
    detail: Portion_label(portion, food.servingLabel),
    total: Food_forPortion(food, portion),
    portion,
  };
}

function isUsable(entry: ILogEntry, data: ReturnType<typeof useNutrition>["data"]): boolean {
  if (entry.refId == null || entry.kind === "quick") {
    return false;
  }
  const table = entry.kind === "food" ? data.foods : entry.kind === "meal" ? data.meals : data.recipes;
  return table[entry.refId] != null && table[entry.refId].deletedAt == null;
}

function Results(props: {
  title: string;
  rows: IRow[];
  onOpen: (row: IRow) => Promise<void>;
  onLog: (row: IRow) => Promise<void>;
}): JSX.Element | null {
  if (props.rows.length === 0) {
    return null;
  }
  return (
    <section aria-label={props.title}>
      <Heading>{props.title}</Heading>
      {props.rows.map((row) => (
        <div key={`${row.kind}:${row.id}`} className="flex items-center border-b border-border-neutral">
          <button
            type="button"
            data-testid={`result-${row.kind}-${row.id}`}
            onClick={() => props.onOpen(row)}
            className="min-h-14 min-w-0 flex-1 py-2 text-left"
          >
            <span className="block truncate text-base">{row.name}</span>
            <span className="text-xs text-text-secondary">{row.detail !== "" ? `${row.detail} · ` : ""}</span>
            {row.total != null && <MacroLine total={row.total} />}
          </button>
          <IconButton
            name={`log-${row.kind}-${row.id}`}
            label={`Log ${row.name} now`}
            onClick={() => props.onLog(row)}
            className="text-text-purple"
          >
            <IconPlus />
          </IconButton>
        </div>
      ))}
    </section>
  );
}
