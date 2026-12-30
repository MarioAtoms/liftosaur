import type { JSX } from "react";
import { NUTRIENT_LABELS, Nutrients_format, Nutrients_formatWithUnit } from "../nutrients";
import { Target_isSet, Target_progress, Target_remaining, Target_status, Target_text } from "../targets";
import { INutrientKey, INutritionTotal, ITargets, NUTRIENT_KEYS } from "../types";

export function MacroLine(props: { total: INutritionTotal; estimated?: boolean }): JSX.Element {
  return (
    <span className="text-xs text-text-secondary">
      <span className="font-bold text-text-purple">{Nutrients_formatWithUnit(props.total, "protein")} protein</span>
      {" · "}
      {Nutrients_formatWithUnit(props.total, "calories")}
      {props.estimated ? " · estimated" : ""}
    </span>
  );
}

export function ProteinRing(props: { total: INutritionTotal; targets: ITargets }): JSX.Element {
  const { total, targets } = props;
  const value = total.nutrients.protein ?? 0;
  const radius = 62;
  const length = 2 * Math.PI * radius;
  const progress = Target_progress(value, targets.protein);
  const goal = Target_isSet(targets.protein);
  const remaining = goal ? Target_remaining(value, targets.protein, "protein") : "no target set";
  const known = total.nutrients.protein != null;
  const text = known ? `${Nutrients_format(total, "protein")} g protein` : "Protein unknown";
  return (
    <div
      className="relative h-40 w-40 shrink-0"
      data-testid="protein-ring"
      role="img"
      aria-label={`${text}, ${remaining}`}
    >
      <svg viewBox="0 0 148 148" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="74" cy="74" r={radius} fill="none" strokeWidth="13" stroke="var(--color-background-neutral)" />
        {progress > 0 && (
          <circle
            cx="74"
            cy="74"
            r={radius}
            fill="none"
            strokeWidth="13"
            strokeLinecap="round"
            stroke="var(--color-button-primarybackground)"
            strokeDasharray={`${length * progress} ${length}`}
          />
        )}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-4xl leading-none font-bold" data-testid="protein-value">
          {known ? Nutrients_format(total, "protein") : "?"}
          {known && <span className="text-lg font-semibold">g</span>}
        </span>
        <span className="text-xs text-text-secondary">protein</span>
        <span className="mt-1 text-xs font-semibold text-text-purple" data-testid="protein-remaining">
          {goal ? remaining : ""}
        </span>
      </div>
    </div>
  );
}

export function MacroBar(props: { nutrient: INutrientKey; total: INutritionTotal; targets: ITargets }): JSX.Element {
  const { nutrient, total, targets } = props;
  const range = targets[nutrient];
  const value = total.nutrients[nutrient] ?? 0;
  const set = Target_isSet(range);
  const isLimit = set && range.min == null;
  const status = Target_status(value, range);
  return (
    <div data-testid={`macro-${nutrient}`}>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span>{NUTRIENT_LABELS[nutrient]}</span>
        <span className="font-semibold tabular-nums">{Nutrients_formatWithUnit(total, nutrient)}</span>
      </div>
      {set && (
        <>
          <div className="my-1 h-1.5 overflow-hidden rounded-full bg-background-neutral">
            <div
              className={`h-full rounded-full ${isLimit ? "bg-icon-neutralsubtle" : "bg-button-primarybackground"}`}
              style={{ width: `${Target_progress(value, range) * 100}%` }}
            />
          </div>
          <p className="text-xs text-text-secondary">
            {status === "in" && !isLimit
              ? `in range, ${Target_text(range, nutrient)}`
              : Target_remaining(value, range, nutrient)}
          </p>
        </>
      )}
    </div>
  );
}

export function NutrientGrid(props: { total: INutritionTotal; keys?: INutrientKey[] }): JSX.Element {
  return (
    <dl className="grid grid-cols-3 gap-x-3 gap-y-2">
      {(props.keys ?? [...NUTRIENT_KEYS]).map((key) => (
        <div key={key} data-testid={`total-${key}`}>
          <dt className="text-xs text-text-secondary">{NUTRIENT_LABELS[key]}</dt>
          <dd className={`text-base font-bold tabular-nums ${key === "protein" ? "text-text-purple" : ""}`}>
            {Nutrients_formatWithUnit(props.total, key)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
