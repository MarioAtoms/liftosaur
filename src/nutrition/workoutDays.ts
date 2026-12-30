import { LocalDay_of } from "./localDay";

export function WorkoutDays_from(history: { startTime: number }[]): Set<string> {
  return new Set(history.map((record) => LocalDay_of(record.startTime)));
}
