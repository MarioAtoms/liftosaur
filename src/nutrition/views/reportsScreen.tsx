import { JSX, useState } from "react";
import { LocalDay_add, LocalDay_label, LocalDay_of, LocalDay_toDate } from "../localDay";
import { NUTRIENT_LABELS, Nutrients_formatWithUnit } from "../nutrients";
import { INutritionReport, Report_build, Report_trend } from "../reports";
import { DAY_TYPE_LABELS, Target_forType, Target_goal } from "../targets";
import { INutrientKey, INutritionTotal, NUTRIENT_KEYS } from "../types";
import { Chart, IChartBar } from "./chart";
import { useNutrition } from "./context";
import { IconLeft, IconRight } from "./icons";
import { Card, Chip, ChipRow, Empty, Heading, IconButton } from "./ui";

export function ReportsScreen(): JSX.Element {
  const { data, host, go, save } = useNutrition();
  const today = LocalDay_of(Date.now());
  const [end, setEnd] = useState(today);
  const [nutrient, setNutrient] = useState<INutrientKey>("protein");
  const from = LocalDay_add(end, -6);
  const report = Report_build(data, from, end, host.workoutDays);
  const trend = Report_trend(data, end, 8, host.workoutDays);
  const weekday = (day: string): string => LocalDay_toDate(day).toLocaleDateString(undefined, { weekday: "short" });
  const bars = report.days.map(
    (day): IChartBar => ({
      label: weekday(day.date),
      value: day.logged ? day.total.nutrients[nutrient] : undefined,
      goal: Target_goal(Target_forType(data.settings, day.dayType)[nutrient]),
      faded: day.excluded,
      marked: day.worked,
      title: LocalDay_label(day.date, today),
    })
  );
  const weeks = trend.map(
    (week): IChartBar => ({
      label: LocalDay_toDate(week.days[0].date).toLocaleDateString(undefined, { month: "numeric", day: "numeric" }),
      value: week.averages[nutrient],
      title: `Week of ${LocalDay_label(week.days[0].date, "")}`,
    })
  );
  return (
    <div className="pb-8" data-testid="reports-screen">
      <div className="flex items-center justify-between">
        <IconButton name="report-previous" label="Earlier week" onClick={() => setEnd(LocalDay_add(end, -7))}>
          <IconLeft />
        </IconButton>
        <span className="font-semibold">
          {end === today ? "Last 7 days" : `7 days to ${LocalDay_label(end, today)}`}
        </span>
        <IconButton
          name="report-next"
          label="Later week"
          onClick={() => setEnd(LocalDay_add(end, 7) > today ? today : LocalDay_add(end, 7))}
        >
          <IconRight />
        </IconButton>
      </div>
      <Overview report={report} />
      <ChipRow label="Nutrient">
        {NUTRIENT_KEYS.map((key) => (
          <Chip key={key} name={`report-${key}`} selected={key === nutrient} onClick={() => setNutrient(key)}>
            {NUTRIENT_LABELS[key]}
          </Chip>
        ))}
      </ChipRow>
      <Heading>{NUTRIENT_LABELS[nutrient]} by day</Heading>
      <Chart bars={bars} nutrient={nutrient} name="chart-days" />
      <Heading>{NUTRIENT_LABELS[nutrient]} average by week</Heading>
      <Chart bars={weeks} nutrient={nutrient} name="chart-weeks" />
      {report.countedDays > 0 && report.workoutDays > 0 && (
        <>
          <Heading>Workout days and other days</Heading>
          <Compare label="Workout days" total={report.trainingAverages} />
          <Compare label="Other days" total={report.otherAverages} />
        </>
      )}
      <Heading>Days</Heading>
      {report.loggedDays === 0 && <Empty>Nothing was logged in these 7 days.</Empty>}
      {report.days
        .filter((day) => day.logged || day.worked)
        .map((day) => (
          <div key={day.date} className="flex min-h-14 items-center gap-2 border-b border-border-neutral">
            <button
              type="button"
              className="min-h-12 min-w-0 flex-1 text-left"
              onClick={() => go({ name: "today", date: day.date })}
            >
              <span className="block">{LocalDay_label(day.date, today)}</span>
              <span className="block text-xs text-text-secondary">
                {[
                  day.logged ? `${Nutrients_formatWithUnit(day.total, "protein")} protein` : "nothing logged",
                  day.logged ? Nutrients_formatWithUnit(day.total, "calories") : "",
                  day.worked ? "workout" : "",
                  day.dayType !== "default" ? DAY_TYPE_LABELS[day.dayType] : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </button>
            {day.logged && (
              <Chip
                name={`exclude-${day.date}`}
                selected={day.excluded}
                onClick={() =>
                  save([
                    {
                      store: "days",
                      key: day.date,
                      value: { ...(data.days[day.date] ?? { date: day.date }), excluded: !day.excluded },
                    },
                  ])
                }
              >
                {day.excluded ? "Left out" : "Leave out"}
              </Chip>
            )}
          </div>
        ))}
    </div>
  );
}

function Overview(props: { report: INutritionReport }): JSX.Element {
  const { report } = props;
  const inRange = (key: "protein" | "calories", days: number): string =>
    report.days.some((day) => day[key] !== "none") ? `${days} of ${report.countedDays}` : "–";
  const averages = { nutrients: report.averages, unknown: report.incomplete };
  const facts: [string, string][] = [
    ["Average protein", report.countedDays > 0 ? Nutrients_formatWithUnit(averages, "protein") : "–"],
    ["Average calories", report.countedDays > 0 ? Nutrients_formatWithUnit(averages, "calories") : "–"],
    ...(["carbs", "fat", "fiber", "satFat"] as const).map((key): [string, string] => [
      `Average ${NUTRIENT_LABELS[key].toLowerCase()}`,
      report.countedDays > 0 ? Nutrients_formatWithUnit(averages, key) : "–",
    ]),
    ["Days in protein range", inRange("protein", report.proteinDays)],
    ["Days in calorie range", inRange("calories", report.calorieDays)],
    ["Days logged", `${report.loggedDays} of 7`],
    ["Workouts", String(report.workoutDays)],
  ];
  return (
    <Card name="report-overview">
      <dl className="grid grid-cols-2 gap-3">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-text-secondary">{label}</dt>
            <dd className="text-lg font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-text-secondary">
        Averages use only the days you logged and didn&apos;t leave out.
      </p>
    </Card>
  );
}

function Compare(props: { label: string; total: INutritionTotal }): JSX.Element {
  const { total } = props;
  return (
    <p className="flex justify-between border-b border-border-neutral py-2 text-sm">
      <span>{props.label}</span>
      <span>
        {Nutrients_formatWithUnit(total, "protein")} protein · {Nutrients_formatWithUnit(total, "calories")}
      </span>
    </p>
  );
}
