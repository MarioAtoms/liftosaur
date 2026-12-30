import { CSV_toString } from "../utils/csv";
import { Csv_safeCell } from "./csv";
import { Grocery_customItem, Grocery_fullName, Grocery_groups, Grocery_quantityText } from "./grocery";
import { IGroceryItem, IGroceryList, INutritionSettings, INutritionWrite } from "./types";

const LIST_ID = "current";

export function GroceryEdit_write(items: IGroceryItem[], now: number): INutritionWrite {
  const value: IGroceryList = { id: LIST_ID, items, updatedAt: now };
  return { store: "grocery", key: LIST_ID, value };
}

export function GroceryEdit_change(
  list: IGroceryList | undefined,
  key: string,
  change: Partial<IGroceryItem>
): IGroceryItem[] {
  return (list?.items ?? []).map((item) => (item.key === key ? { ...item, ...change } : item));
}

export function GroceryEdit_remove(
  list: IGroceryList | undefined,
  keep: (item: IGroceryItem) => boolean
): IGroceryItem[] {
  return (list?.items ?? []).filter(keep);
}

export function GroceryEdit_find(list: IGroceryList | undefined, name: string): IGroceryItem | undefined {
  return list?.items.find((row) => Grocery_fullName(row.name) === Grocery_fullName(name));
}

export function GroceryEdit_add(
  list: IGroceryList | undefined,
  name: string,
  settings: INutritionSettings
): IGroceryItem[] {
  const item = Grocery_customItem(name, settings);
  const items = list?.items ?? [];
  const existing = GroceryEdit_find(list, name);
  if (existing == null) {
    const same = items.filter((row) => row.key === item.key || row.key.startsWith(`${item.key}#`)).length;
    const key = same > 0 ? `${item.key}#${same}${Date.now().toString(36)}` : item.key;
    return [...items, { ...item, id: key, key }];
  }
  const bought = existing.checked ? { quantities: [], notes: [], from: [] } : {};
  return GroceryEdit_change(list, existing.key, { have: false, checked: false, ...bought });
}

export function GroceryEdit_moveDepartment(settings: INutritionSettings, name: string, step: number): string[] {
  const departments = [...settings.departments];
  const index = departments.indexOf(name);
  const target = index + step;
  if (index < 0 || target < 0 || target >= departments.length) {
    return departments;
  }
  departments.splice(index, 1);
  departments.splice(target, 0, name);
  return departments;
}

export function GroceryEdit_csv(list: IGroceryList, settings: INutritionSettings): string {
  const rows = Grocery_groups(list, settings).flatMap((group) =>
    group.items.map((item) => [
      Csv_safeCell(group.department),
      Csv_safeCell(item.name),
      item.quantities.map(Grocery_quantityText).join(" + "),
      item.checked ? "yes" : "no",
    ])
  );
  return CSV_toString([["Department", "Item", "Amount", "Checked"], ...rows]);
}
