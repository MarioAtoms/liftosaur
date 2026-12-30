import { JSX, useRef, useState } from "react";
import { Diary_lastPortion, Diary_resolveSection, ILogRequest } from "../diary";
import { ILogPlan, Log_plan, Log_time } from "../logging";
import { Portion_label } from "../amounts";
import { Nutrients_formatWithUnit } from "../nutrients";
import { Recipe_displayName } from "../recipes";
import { IPortion, IRecipe, ITargetKind } from "../types";
import { INutritionContext, useNutrition } from "./context";
import { IPortionChoice, PortionSheet } from "./portionSheet";
import { Button, Sheet, Stack } from "./ui";
import { useOneAtATime } from "./useOneAtATime";

interface ITarget {
  kind: ITargetKind;
  id: string;
  recipe?: IRecipe;
  sectionId?: string;
}

const DOUBLE_TAP_MS = 700;

type IFlowState =
  | { type: "portion"; target: ITarget; start: IPortion }
  | { type: "rice"; plan: Extract<ILogPlan, { type: "rice" }>; target: ITarget; choice?: Partial<IPortionChoice> };

export interface ILogFlow {
  choose: (target: ITarget, start?: IPortion) => void;
  log: (target: ITarget, portion?: IPortion) => Promise<void>;
  element: JSX.Element | null;
}

export function Target_name(context: Pick<INutritionContext, "data">, target: ITarget): string {
  const { data } = context;
  if (target.recipe != null) {
    return Recipe_displayName(target.recipe);
  }
  const row =
    target.kind === "food" ? data.foods[target.id] : target.kind === "meal" ? data.meals[target.id] : undefined;
  return row?.name ?? (data.recipes[target.id] != null ? Recipe_displayName(data.recipes[target.id]) : "Deleted item");
}

export function useLogFlow(options: { date: string; sectionId?: string; onLogged?: () => void }): ILogFlow {
  const context = useNutrition();
  const { data } = context;
  const [state, setState] = useState<IFlowState>();
  const { once } = useOneAtATime();
  const lastTap = useRef({ key: "", at: 0 });
  const sectionFor = (target: ITarget): string => {
    const own = target.kind === "meal" ? data.meals[target.id]?.sectionId : undefined;
    const wanted = target.sectionId ?? options.sectionId ?? own;
    return Diary_resolveSection(data.settings.sections, wanted, Date.now());
  };

  const finish = async (plan: ILogPlan, target: ITarget, choice?: Partial<IPortionChoice>): Promise<void> => {
    if (plan.type === "rice") {
      setState({ type: "rice", plan, target, choice });
      return;
    }
    if (plan.type === "needs-portion") {
      setState({ type: "portion", target, start: Diary_lastPortion(data, target.kind, target.id) });
      return;
    }
    if (plan.type === "not-found") {
      context.notify("That item was deleted, so nothing was logged.");
      return;
    }
    const { entry } = plan;
    const amount = `${Portion_label(entry.portion)}, ${Nutrients_formatWithUnit(entry, "protein")} protein`;
    if (await context.save(plan.writes, `Logged ${entry.name}: ${amount}`)) {
      setState(undefined);
      options.onLogged?.();
    }
  };

  const run = (target: ITarget, choice?: Partial<IPortionChoice>, riceOk?: boolean): Promise<void> => {
    const request: ILogRequest = {
      ...target,
      portion: choice?.portion,
      sectionId: choice?.sectionId ?? target.sectionId ?? options.sectionId,
      date: options.date,
      via: "tap",
    };
    const now = Log_time(options.date, Date.now());
    const { saveAs: savePortionAs, makeUsual } = choice ?? {};
    const plan = Log_plan(data, request, { id: context.newId(), now, riceOk, savePortionAs, makeUsual });
    return once(() => finish(plan, target, choice));
  };

  const tap = async (target: ITarget, portion?: IPortion): Promise<void> => {
    const key = `${target.kind}:${target.id}`;
    const now = Date.now();
    const again = lastTap.current.key === key && now - lastTap.current.at < DOUBLE_TAP_MS;
    lastTap.current = { key, at: now };
    if (!again) {
      await run(target, { portion });
    }
  };

  let element: JSX.Element | null = null;
  if (state?.type === "portion") {
    element = (
      <PortionSheet
        kind={state.target.kind}
        id={state.target.id}
        recipe={state.target.recipe}
        title={Target_name(context, state.target)}
        start={state.start}
        sectionId={sectionFor(state.target)}
        action="Log it"
        onSubmit={(choice) => run(state.target, choice)}
        onClose={() => setState(undefined)}
      />
    );
  } else if (state?.type === "rice") {
    element = (
      <Sheet title="Rice twice?" name="rice-warning" onClose={() => setState(undefined)}>
        <Stack>
          <p className="text-sm">{state.plan.other.name} already includes rice in this meal. Log this rice as well?</p>
          <Button name="rice-confirm" kind="primary" wide onClick={() => run(state.target, state.choice, true)}>
            Log it too
          </Button>
          <Button name="rice-cancel" wide onClick={() => setState(undefined)}>
            Don&apos;t log it
          </Button>
        </Stack>
      </Sheet>
    );
  }

  return {
    choose: (target, start) =>
      setState({ type: "portion", target, start: start ?? Diary_lastPortion(data, target.kind, target.id) }),
    log: tap,
    element,
  };
}
