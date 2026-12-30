import type { JSX } from "react";
import { Nutrients_round, Nutrients_unit } from "../nutrients";
import { INutrientKey } from "../types";

export interface IChartBar {
  label: string;
  title: string;
  value?: number;
  goal?: number;
  faded?: boolean;
  marked?: boolean;
}

const HEIGHT = 120;

export function Chart(props: { bars: IChartBar[]; nutrient: INutrientKey; name: string }): JSX.Element {
  const { bars, nutrient } = props;
  const top = Math.max(1, ...bars.map((bar) => Math.max(bar.value ?? 0, bar.goal ?? 0)));
  const unit = Nutrients_unit(nutrient);
  const text = (value: number | undefined): string =>
    value == null ? "nothing logged" : `${Nutrients_round(value, nutrient)} ${unit}`;
  const hasGoal = bars.some((bar) => bar.goal != null);
  return (
    <figure data-testid={props.name}>
      <ul className="flex items-end gap-2">
        {bars.map((bar, index) => (
          <li key={index} className="min-w-0 flex-1 text-center" aria-label={`${bar.title}: ${text(bar.value)}`}>
            <span className="block text-xs tabular-nums" aria-hidden="true">
              {bar.value == null ? "" : Nutrients_round(bar.value, nutrient)}
            </span>
            <span className="relative mx-auto block w-full max-w-9" style={{ height: HEIGHT }}>
              <span
                className={`absolute inset-x-0 bottom-0 rounded-t-sm bg-button-primarybackground ${bar.faded ? "opacity-30" : ""}`}
                style={{ height: ((bar.value ?? 0) / top) * HEIGHT }}
              />
              {bar.goal != null && (
                <span
                  className="absolute -inset-x-1 border-t-2 border-dashed border-text-secondary"
                  style={{ bottom: (bar.goal / top) * HEIGHT }}
                />
              )}
            </span>
            <span className="block border-t border-border-neutral pt-1 text-xs text-text-secondary" aria-hidden="true">
              {bar.label}
            </span>
            <span className="block h-3 text-xs leading-3 text-text-purple" aria-hidden="true">
              {bar.marked ? "●" : ""}
            </span>
          </li>
        ))}
      </ul>
      {(hasGoal || bars.some((bar) => bar.marked)) && (
        <figcaption className="mt-1 text-xs text-text-secondary">
          {[hasGoal ? "Dashed line: your target." : "", bars.some((bar) => bar.marked) ? "Dot: workout day." : ""]
            .filter(Boolean)
            .join(" ")}
        </figcaption>
      )}
    </figure>
  );
}
