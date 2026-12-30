import { IMealSection, INutritionData, INutritionWrite } from "./types";

export function Section_time(minute: number): string {
  const hours = String(Math.floor(minute / 60)).padStart(2, "0");
  return `${hours}:${String(minute % 60).padStart(2, "0")}`;
}

export function Section_minute(time: string): number | undefined {
  const match = time.match(/^(\d{1,2}):(\d{2})/);
  if (match == null) {
    return undefined;
  }
  const minute = Number(match[1]) * 60 + Number(match[2]);
  return minute < 24 * 60 ? minute : undefined;
}

export function Section_move(sections: IMealSection[], id: string, step: number): IMealSection[] {
  const index = sections.findIndex((section) => section.id === id);
  const target = index + step;
  if (index < 0 || target < 0 || target >= sections.length) {
    return sections;
  }
  const next = [...sections];
  const [row] = next.splice(index, 1);
  next.splice(target, 0, row);
  return next;
}

export function Section_remove(data: INutritionData, id: string, moveTo: string, now: number): INutritionWrite[] {
  const sections = data.settings.sections.filter((section) => section.id !== id);
  const writes: INutritionWrite[] = [
    { store: "settings", key: "settings", value: { ...data.settings, sections } },
    ...Object.values(data.logs)
      .filter((entry) => entry.sectionId === id)
      .map((entry): INutritionWrite => ({ store: "logs", key: entry.id, value: { ...entry, sectionId: moveTo } })),
    ...Object.values(data.plan)
      .filter((meal) => meal.sectionId === id)
      .map((meal): INutritionWrite => ({ store: "plan", key: meal.id, value: { ...meal, sectionId: moveTo } })),
    ...Object.values(data.meals)
      .filter((meal) => meal.sectionId === id)
      .map(
        (meal): INutritionWrite => ({
          store: "meals",
          key: meal.id,
          value: { ...meal, sectionId: moveTo, updatedAt: now },
        })
      ),
  ];
  return writes;
}
