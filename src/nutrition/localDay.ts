function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function LocalDay_of(time: number | Date): string {
  const date = new Date(time);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function LocalDay_isValid(day: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) {
    return false;
  }
  return LocalDay_of(LocalDay_toDate(day)) === day;
}

// Noon, because midnight does not exist on some daylight-saving days.
export function LocalDay_toDate(day: string): Date {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(year, month - 1, date, 12, 0, 0, 0);
}

export function LocalDay_add(day: string, days: number): string {
  const date = LocalDay_toDate(day);
  date.setDate(date.getDate() + days);
  return LocalDay_of(date);
}

export function LocalDay_weekday(day: string): number {
  return LocalDay_toDate(day).getDay();
}

export function LocalDay_minuteOfDay(time: number | Date): number {
  const date = new Date(time);
  return date.getHours() * 60 + date.getMinutes();
}

export function LocalDay_range(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = LocalDay_add(day, 1)) {
    days.push(day);
  }
  return days;
}

export function LocalDay_startOfWeek(day: string, startsMonday: boolean): string {
  const weekday = LocalDay_weekday(day);
  return LocalDay_add(day, -(startsMonday ? (weekday + 6) % 7 : weekday));
}

export function LocalDay_label(day: string, today: string): string {
  if (day === today) {
    return "Today";
  }
  if (day === LocalDay_add(today, -1)) {
    return "Yesterday";
  }
  if (day === LocalDay_add(today, 1)) {
    return "Tomorrow";
  }
  return LocalDay_toDate(day).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: day.slice(0, 4) === today.slice(0, 4) ? undefined : "numeric",
  });
}

export function LocalDay_monthGrid(day: string, startsMonday: boolean): string[] {
  const first = `${day.slice(0, 8)}01`;
  const start = LocalDay_startOfWeek(first, startsMonday);
  return LocalDay_range(start, LocalDay_add(start, 41));
}
