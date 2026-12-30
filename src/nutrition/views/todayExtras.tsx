import type { JSX } from "react";
import { Portion_label } from "../amounts";
import { Meal_compare } from "../foodSearch";
import { Meal_forPortion, Meal_quickPortion } from "../foods";
import { Plan_eaten, Plan_forDay } from "../mealPlan";
import { Settings_backupDue } from "../settings";
import { Suggestion_list } from "../suggestions";
import { INutritionTotal, ISavedMeal, ITargets } from "../types";
import { useNutrition } from "./context";
import { MacroLine } from "./macros";
import { Button, Heading, Notice } from "./ui";
import { useLogFlow } from "./useLogFlow";
import { useLongPress } from "./useLongPress";

export function Usuals(props: { date: string }): JSX.Element | null {
  const { data, go } = useNutrition();
  const flow = useLogFlow({ date: props.date });
  const meals = Object.values(data.meals)
    .filter((meal) => meal.deletedAt == null)
    .sort(Meal_compare)
    .slice(0, 8);
  if (meals.length === 0) {
    return null;
  }
  return (
    <section aria-label="Usuals">
      <Heading
        right={
          <button
            type="button"
            data-testid="edit-usuals"
            className="min-h-11 text-sm font-semibold text-text-purple"
            onClick={() => go({ name: "usuals" })}
          >
            Edit
          </button>
        }
      >
        Usuals
      </Heading>
      <div className="grid grid-cols-2 gap-2">
        {meals.map((meal) => (
          <UsualButton
            key={meal.id}
            meal={meal}
            onLog={() => flow.log({ kind: "meal", id: meal.id })}
            onChoose={() => flow.choose({ kind: "meal", id: meal.id })}
          />
        ))}
      </div>
      <p className="mt-1 text-xs text-text-secondary">Tap to log. Press and hold to choose the amount.</p>
      {flow.element}
    </section>
  );
}

function UsualButton(props: { meal: ISavedMeal; onLog: () => void; onChoose: () => void }): JSX.Element {
  const { data } = useNutrition();
  const { meal } = props;
  const portion = Meal_quickPortion(meal);
  const press = useLongPress(props.onLog, props.onChoose);
  return (
    <button
      type="button"
      data-testid={`usual-${meal.id}`}
      {...press}
      className="min-h-16 touch-manipulation rounded-lg select-none border border-border-cardpurple bg-background-cardpurple px-3 py-2 text-left"
    >
      <span className="line-clamp-2 block text-sm font-semibold">{meal.name}</span>
      {portion != null ? (
        <>
          {portion.grams != null && <span className="text-xs text-text-secondary">{Portion_label(portion)} · </span>}
          <MacroLine total={Meal_forPortion(meal, portion, data)} />
        </>
      ) : (
        <span className="text-xs text-text-secondary">Asks for the weight once</span>
      )}
    </button>
  );
}

export function PlannedMeals(props: { date: string }): JSX.Element | null {
  const { data, go } = useNutrition();
  const flow = useLogFlow({ date: props.date });
  const planned = Plan_forDay(data, props.date);
  if (planned.length === 0) {
    return null;
  }
  const eaten = Plan_eaten(data, props.date);
  return (
    <section aria-label="Planned meals">
      <Heading>Planned</Heading>
      {planned.map((meal) => (
        <div key={meal.id} className="flex min-h-14 items-center gap-2 border-b border-border-neutral">
          <button
            type="button"
            className="min-h-12 min-w-0 flex-1 truncate text-left text-base"
            onClick={() => go({ name: "recipe", id: meal.recipeId })}
          >
            {data.recipes[meal.recipeId].name}
          </button>
          {eaten.has(meal.id) ? (
            <span className="text-sm text-text-secondary">Logged</span>
          ) : (
            <Button
              name={`planned-log-${meal.recipeId}`}
              small
              onClick={() =>
                flow.choose(
                  { kind: "recipe", id: meal.recipeId, sectionId: meal.sectionId },
                  { servings: meal.servings }
                )
              }
            >
              Log
            </Button>
          )}
        </div>
      ))}
      {flow.element}
    </section>
  );
}

export function Suggestions(props: { total: INutritionTotal; targets: ITargets; date: string }): JSX.Element | null {
  const { data } = useNutrition();
  const flow = useLogFlow({ date: props.date });
  const rows = Suggestion_list(data, props.total.nutrients, props.targets);
  if (rows.length === 0) {
    return null;
  }
  return (
    <section aria-label="Fits what's left" data-testid="suggestions">
      <Heading>Fits what&apos;s left today</Heading>
      {rows.map((row) => (
        <button
          key={`${row.kind}:${row.id}`}
          type="button"
          onClick={() => flow.choose({ kind: row.kind, id: row.id }, row.portion)}
          className="flex min-h-14 w-full flex-col justify-center border-b border-border-neutral py-2 text-left"
        >
          <span className="text-base">{row.name}</span>
          <MacroLine total={row.total} estimated />
        </button>
      ))}
      {flow.element}
    </section>
  );
}

export function BackupReminder(): JSX.Element | null {
  const { data, go, saveSettings } = useNutrition();
  if (!Settings_backupDue(data.settings, Object.keys(data.logs).length, Date.now())) {
    return null;
  }
  return (
    <div className="mb-3">
      <Notice name="backup-reminder" tone="warning">
        <p>Your food log lives only on this device. Save a backup file so you don&apos;t lose it.</p>
        <div className="mt-2 flex gap-2">
          <Button name="backup-now" small onClick={() => go({ name: "backup" })}>
            Back up
          </Button>
          <Button name="backup-later" small kind="quiet" onClick={() => saveSettings({ backupSnoozedAt: Date.now() })}>
            Later
          </Button>
        </div>
      </Notice>
    </div>
  );
}
