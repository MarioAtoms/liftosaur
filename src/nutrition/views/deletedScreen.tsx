import type { JSX } from "react";
import { Recipe_displayName } from "../recipes";
import { INutritionStoreName } from "../types";
import { useNutrition } from "./context";
import { Button, Empty, Heading } from "./ui";

interface IDeletedRow {
  id: string;
  name: string;
  value: { deletedAt?: number };
}

export function DeletedScreen(): JSX.Element {
  const { data } = useNutrition();
  const deleted = <T extends { id: string; deletedAt?: number }>(
    table: Record<string, T>,
    name: (row: T) => string
  ): IDeletedRow[] =>
    Object.values(table)
      .filter((row) => row.deletedAt != null)
      .sort((a, b) => b.deletedAt! - a.deletedAt!)
      .map((row) => ({ id: row.id, name: name(row), value: row }));
  const groups: [string, INutritionStoreName, IDeletedRow[]][] = [
    ["Recipes", "recipes", deleted(data.recipes, Recipe_displayName)],
    ["Usuals", "meals", deleted(data.meals, (meal) => meal.name)],
    ["Foods", "foods", deleted(data.foods, (food) => food.name)],
    ["NFC tags", "tags", deleted(data.tags, (tag) => tag.name)],
  ];
  const shown = groups.filter(([, , rows]) => rows.length > 0);
  return (
    <div className="pb-8" data-testid="deleted-screen">
      <p className="text-sm text-text-secondary">Put back a recipe, usual, food or tag that you deleted.</p>
      {shown.map(([title, store, rows]) => (
        <DeletedGroup key={store} title={title} store={store} rows={rows} />
      ))}
      {shown.length === 0 && <Empty>Nothing is deleted.</Empty>}
    </div>
  );
}

function DeletedGroup(props: { title: string; store: INutritionStoreName; rows: IDeletedRow[] }): JSX.Element {
  const { save } = useNutrition();
  const restore = (row: IDeletedRow): void => {
    const value = { ...row.value, deletedAt: undefined };
    save([{ store: props.store, key: row.id, value }], `Put back ${row.name}`);
  };
  return (
    <section aria-label={props.title}>
      <Heading>{props.title}</Heading>
      {props.rows.map((row) => (
        <div key={row.id} className="flex min-h-14 items-center gap-2 border-b border-border-neutral">
          <span className="min-w-0 flex-1">{row.name}</span>
          <Button name={`restore-${row.id}`} small label={`Put back ${row.name}`} onClick={() => restore(row)}>
            Put back
          </Button>
        </div>
      ))}
    </section>
  );
}
