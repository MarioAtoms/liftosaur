import { JSX, useState } from "react";
import { LocalDay_add, LocalDay_label, LocalDay_monthGrid, LocalDay_of, LocalDay_toDate } from "../localDay";
import { DAY_TYPE_LABELS, Target_dayType } from "../targets";
import { IDayTypeId } from "../types";
import { useNutrition } from "./context";
import { IconLeft, IconRight } from "./icons";
import { Button, Chip, ChipRow, IconButton, Sheet, Stack, Toggle } from "./ui";

const DAY_TYPES: IDayTypeId[] = ["default", "training", "walking", "rest"];

export function DaySheet(props: {
  date: string;
  onDate: (date: string) => void;
  onCopy: (from: string) => void;
  onClose: () => void;
}): JSX.Element {
  const { data, host, save } = useNutrition();
  const { date } = props;
  const [copying, setCopying] = useState(false);
  const day = data.days[date] ?? { date };
  const pick = (next: string): void => {
    if (copying) {
      props.onCopy(next);
    } else {
      props.onDate(next);
    }
    props.onClose();
  };
  return (
    <Sheet title={copying ? "Copy from which day?" : "Pick a day"} name="day-sheet" onClose={props.onClose}>
      <Stack>
        <Calendar date={date} onPick={pick} />
        {!copying && (
          <>
            <div>
              <p className="mb-1 text-xs text-text-secondary">This day&apos;s targets</p>
              <ChipRow label="Day type">
                {DAY_TYPES.map((type) => (
                  <Chip
                    key={type}
                    name={`day-type-${type}`}
                    selected={Target_dayType(data, date, host.workoutDays) === type}
                    onClick={() => save([{ store: "days", key: date, value: { ...day, dayType: type } }])}
                  >
                    {DAY_TYPE_LABELS[type]}
                  </Chip>
                ))}
                {day.dayType != null && (
                  <Chip
                    name="day-type-auto"
                    onClick={() => save([{ store: "days", key: date, value: { ...day, dayType: undefined } }])}
                  >
                    Back to schedule
                  </Chip>
                )}
              </ChipRow>
            </div>
            <Toggle
              name="day-exclude"
              label="Leave this day out of averages"
              checked={day.excluded ?? false}
              onChange={(excluded) => save([{ store: "days", key: date, value: { ...day, excluded } }])}
            />
            <Button name="copy-day" onClick={() => setCopying(true)}>
              Copy meals from another day
            </Button>
          </>
        )}
      </Stack>
    </Sheet>
  );
}

function Calendar(props: { date: string; onPick: (date: string) => void }): JSX.Element {
  const { data, host } = useNutrition();
  const [month, setMonth] = useState(`${props.date.slice(0, 8)}01`);
  const today = LocalDay_of(Date.now());
  const logged = new Set(Object.values(data.logs).map((entry) => entry.date));
  const days = LocalDay_monthGrid(month, host.startsMonday);
  const shift = (step: number): void => {
    setMonth(`${LocalDay_add(month, step > 0 ? 31 : -1).slice(0, 8)}01`);
  };
  return (
    <div>
      <div className="flex items-center justify-between">
        <IconButton name="month-previous" label="Previous month" onClick={() => shift(-1)}>
          <IconLeft />
        </IconButton>
        <span className="font-semibold">
          {LocalDay_toDate(month).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
        </span>
        <IconButton name="month-next" label="Next month" onClick={() => shift(1)}>
          <IconRight />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 text-center">
        {days.slice(0, 7).map((day) => (
          <span key={day} className="text-xs text-text-secondary" aria-hidden="true">
            {LocalDay_toDate(day).toLocaleDateString(undefined, { weekday: "narrow" })}
          </span>
        ))}
        {days.map((day) => (
          <button
            key={day}
            type="button"
            data-testid={`calendar-${day}`}
            aria-label={`${LocalDay_label(day, today)}${logged.has(day) ? ", has meals" : ""}`}
            aria-current={day === today ? "date" : undefined}
            onClick={() => props.onPick(day)}
            className={`relative mx-auto h-11 w-11 rounded-full text-sm ${
              day === props.date
                ? "bg-button-primarybackground font-bold text-button-primarylabel"
                : day.slice(0, 7) === month.slice(0, 7)
                  ? "text-text-primary"
                  : "text-text-secondarysubtle"
            }`}
          >
            {Number(day.slice(8))}
            {logged.has(day) && (
              <span
                className={`absolute bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${
                  day === props.date ? "bg-button-primarylabel" : "bg-icon-purple"
                }`}
              />
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
