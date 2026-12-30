import { JSX, useEffect, useState } from "react";
import { Diary_sectionAt } from "../diary";
import { LocalDay_of } from "../localDay";
import { Ingredient_displayUnits, Recipe_displayName, Recipe_scale } from "../recipes";
import { useNutrition } from "./context";
import { Button, Empty, Heading, Notice } from "./ui";
import { useLogFlow } from "./useLogFlow";

function useWakeLock(enabled: boolean): "on" | "off" | "unsupported" {
  const [state, setState] = useState<"on" | "off" | "unsupported">("off");
  useEffect(() => {
    if (!enabled) {
      setState("off");
      return undefined;
    }
    if (navigator.wakeLock == null) {
      setState("unsupported");
      return undefined;
    }
    let lock: WakeLockSentinel | undefined;
    let active = true;
    const request = async (): Promise<void> => {
      if (document.visibilityState !== "visible") {
        return;
      }
      try {
        const next = await navigator.wakeLock.request("screen");
        if (!active) {
          await next.release();
          return;
        }
        lock = next;
        setState("on");
      } catch {
        setState("off");
      }
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", request);
      lock?.release();
    };
  }, [enabled]);
  return state;
}

export function CookScreen(props: { id: string; servings: number }): JSX.Element {
  const { data, back } = useNutrition();
  const recipe = data.recipes[props.id];
  const [step, setStep] = useState(0);
  const [done, setDone] = useState<string[]>([]);
  const lock = useWakeLock(data.settings.keepAwake);
  const now = Date.now();
  const sectionId = Diary_sectionAt(data.settings.sections, now);
  const flow = useLogFlow({ date: LocalDay_of(now), sectionId, onLogged: back });
  if (recipe == null) {
    return <Empty>This recipe isn&apos;t on this device.</Empty>;
  }
  const shown = Recipe_scale(recipe, props.servings);
  const count = recipe.steps.length;
  const last = step >= count - 1;
  return (
    <div className="pb-8" data-testid="cook-mode">
      <h2 className="text-xl font-bold">{Recipe_displayName(recipe)}</h2>
      <p className="text-sm text-text-secondary">
        {shown.servings} servings
        {lock === "on" ? " · the screen stays on" : ""}
      </p>
      {lock === "unsupported" && (
        <Notice>
          This browser can&apos;t keep the screen on. Raise the screen timeout in your phone&apos;s settings.
        </Notice>
      )}
      {count > 0 && (
        <section className="mt-4 rounded-2xl bg-background-subtlecardpurple p-5" aria-live="polite">
          <p className="text-sm font-semibold text-text-purple">
            Step {step + 1} of {count}
          </p>
          <p className="mt-2 text-2xl leading-snug" data-testid="cook-step">
            {recipe.steps[step]}
          </p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            <Button name="cook-back" disabled={step === 0} onClick={() => setStep(step - 1)}>
              Back
            </Button>
            <Button name="cook-next" kind="primary" disabled={last} onClick={() => setStep(step + 1)}>
              Next
            </Button>
          </div>
        </section>
      )}
      <Heading>Ingredients</Heading>
      <ul>
        {shown.ingredients.map((ingredient) => {
          const checked = done.includes(ingredient.id);
          const toggle = checked ? done.filter((id) => id !== ingredient.id) : [...done, ingredient.id];
          return (
            <li key={ingredient.id}>
              <label className="flex min-h-14 items-center gap-3 border-b border-border-neutral text-lg">
                <input
                  type="checkbox"
                  className="h-6 w-6 shrink-0 accent-[var(--color-button-primarybackground)]"
                  checked={checked}
                  onChange={() => setDone(toggle)}
                />
                <span className={checked ? "text-text-secondary line-through" : ""}>
                  {Ingredient_displayUnits(ingredient, data.foods, data.settings.units)}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="mt-6">
        <Button
          name="cook-log"
          kind="primary"
          wide
          onClick={() => flow.choose({ kind: "recipe", id: recipe.id, recipe })}
        >
          Done cooking, log a serving
        </Button>
      </div>
      {flow.element}
    </div>
  );
}
