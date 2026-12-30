import { JSX, useState } from "react";
import { Amount_format, Amount_parse } from "../amounts";
import { Diary_sectionChoices, Diary_visibleSections } from "../diary";
import { LocalDay_add, LocalDay_label, LocalDay_of, LocalDay_range, LocalDay_startOfWeek } from "../localDay";
import { Plan_addRotation, Plan_clear, Plan_forDay } from "../mealPlan";
import { IPlannedMeal } from "../types";
import { useNutrition } from "./context";
import { IconLeft, IconRight } from "./icons";
import { RecipePicker } from "./recipePicker";
import { Button, Heading, IconButton, NumberField, Row, Select, Sheet, Stack } from "./ui";

export function PlanScreen(): JSX.Element {
  const { data, host, go, save, newId } = useNutrition();
  const today = LocalDay_of(Date.now());
  const [week, setWeek] = useState(LocalDay_startOfWeek(today, host.startsMonday));
  const [adding, setAdding] = useState<string>();
  const [editing, setEditing] = useState<IPlannedMeal>();
  const days = LocalDay_range(week, LocalDay_add(week, 6));
  const sections = new Map(data.settings.sections.map((section) => [section.id, section.name]));
  const count = days.reduce((sum, day) => sum + Plan_forDay(data, day).length, 0);
  return (
    <div className="pb-8" data-testid="plan-screen">
      <p className="text-sm text-text-secondary">Planned meals show on Today. Nothing is logged until you tap Log.</p>
      <div className="flex items-center justify-between">
        <IconButton name="week-previous" label="Previous week" onClick={() => setWeek(LocalDay_add(week, -7))}>
          <IconLeft />
        </IconButton>
        <span className="font-semibold">Week of {LocalDay_label(week, "")}</span>
        <IconButton name="week-next" label="Next week" onClick={() => setWeek(LocalDay_add(week, 7))}>
          <IconRight />
        </IconButton>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          name="plan-rotation"
          small
          onClick={() => save(Plan_addRotation(data, week, newId), "Added the recipe book's week")}
        >
          Use the recipe book&apos;s week
        </Button>
        {count > 0 && (
          <Button name="plan-clear" small onClick={() => save(Plan_clear(data, week, days[6]), "Cleared the week")}>
            Clear week
          </Button>
        )}
      </div>
      {days.map((day) => (
        <section key={day}>
          <Heading
            right={
              <Button name={`plan-add-${day}`} small kind="quiet" onClick={() => setAdding(day)}>
                Add
              </Button>
            }
          >
            {LocalDay_label(day, today)}
          </Heading>
          {Plan_forDay(data, day).map((meal) => (
            <div key={meal.id} className="flex min-h-14 items-center gap-2 border-b border-border-neutral">
              <button
                type="button"
                className="min-h-12 min-w-0 flex-1 text-left"
                onClick={() => go({ name: "recipe", id: meal.recipeId })}
              >
                <span className="block">{data.recipes[meal.recipeId].name}</span>
                <span className="block text-xs text-text-secondary">
                  {sections.get(meal.sectionId) ?? "Other"} · {Amount_format(meal.servings)} a person
                </span>
              </button>
              <Button name={`plan-edit-${meal.id}`} small kind="quiet" onClick={() => setEditing(meal)}>
                Edit
              </Button>
            </div>
          ))}
        </section>
      ))}
      {adding != null && (
        <Sheet title={`Plan for ${LocalDay_label(adding, today)}`} name="plan-add" onClose={() => setAdding(undefined)}>
          <RecipePicker
            onPick={async (recipeId) => {
              const [type] = data.recipes[recipeId].mealTypes;
              const visible = Diary_visibleSections(data.settings.sections);
              const section = visible.find((row) => row.id === type || row.id === `${type}s`) ?? visible[0];
              const id = newId();
              const value = { id, date: adding, sectionId: section?.id ?? "other", recipeId, servings: 1 };
              await save([{ store: "plan", key: id, value }], `Planned ${data.recipes[recipeId].name}`);
              setAdding(undefined);
            }}
          />
        </Sheet>
      )}
      {editing != null && <PlanSheet meal={editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

function PlanSheet(props: { meal: IPlannedMeal; onClose: () => void }): JSX.Element {
  const { data, save } = useNutrition();
  const [meal, setMeal] = useState(props.meal);
  const [servings, setServings] = useState(Amount_format(meal.servings));
  const amount = Amount_parse(servings);
  const write = async (value: IPlannedMeal | undefined, text: string): Promise<void> => {
    if (await save([{ store: "plan", key: meal.id, value }], text)) {
      props.onClose();
    }
  };
  return (
    <Sheet title={data.recipes[meal.recipeId].name} name="plan-sheet" onClose={props.onClose}>
      <Stack>
        <Row>
          <NumberField label="Servings a person" name="plan-servings" value={servings} onText={setServings} />
          <Select
            label="Meal"
            name="plan-section"
            value={meal.sectionId}
            options={Diary_sectionChoices(data.settings.sections, meal.sectionId)}
            onChange={(sectionId) => setMeal({ ...meal, sectionId })}
          />
        </Row>
        <Button
          name="plan-save"
          kind="primary"
          wide
          disabled={!((amount ?? 0) > 0)}
          onClick={() => write({ ...meal, servings: amount! }, "Updated the plan")}
        >
          Save
        </Button>
        <Button name="plan-remove" kind="danger" wide onClick={() => write(undefined, "Removed from the plan")}>
          Remove
        </Button>
      </Stack>
    </Sheet>
  );
}
