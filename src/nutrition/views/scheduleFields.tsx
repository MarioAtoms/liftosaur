import type { JSX } from "react";
import { LocalDay_add, LocalDay_toDate } from "../localDay";
import { DAY_TYPE_LABELS } from "../targets";
import { IDayTypeId } from "../types";
import { Select } from "./ui";

const A_SUNDAY = "2023-01-01";
const TYPES: IDayTypeId[] = ["default", "training", "walking", "rest"];

export function ScheduleFields(props: {
  value: IDayTypeId[];
  startsMonday: boolean;
  onChange: (value: IDayTypeId[]) => void;
}): JSX.Element {
  const order = props.startsMonday ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  return (
    <div className="grid grid-cols-2 gap-3">
      {order.map((weekday) => (
        <Select
          key={weekday}
          label={LocalDay_toDate(LocalDay_add(A_SUNDAY, weekday)).toLocaleDateString(undefined, { weekday: "long" })}
          name={`schedule-${weekday}`}
          value={props.value[weekday]}
          options={TYPES.map((type) => [type, DAY_TYPE_LABELS[type]])}
          onChange={(type) =>
            props.onChange(props.value.map((current, index) => (index === weekday ? (type as IDayTypeId) : current)))
          }
        />
      ))}
    </div>
  );
}
