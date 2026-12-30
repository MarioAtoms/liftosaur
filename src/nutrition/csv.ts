import Papa from "papaparse";
import { CSV_toString } from "../utils/csv";
import { Amount_plainNumber } from "./amounts";
import { Food_nameSuggestsDairy } from "./foods";
import { LocalDay_isValid } from "./localDay";
import { IFood, ILogEntry, IMealSection, INutrientKey, INutrients, ITargetKind, NUTRIENT_KEYS } from "./types";

export const NUTRIENT_COLUMNS: Record<INutrientKey, string> = {
  calories: "calories",
  protein: "protein_g",
  carbs: "carbs_g",
  fat: "fat_g",
  fiber: "fiber_g",
  satFat: "saturated_fat_g",
};

const LOG_COLUMNS = ["id", "date", "time", "meal", "name", "kind", "ref_id", "servings", "grams"];

export function Csv_safeCell(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

export function Csv_unsafeCell(value: string): string {
  return /^'[=+\-@\t\r]/.test(value) ? value.slice(1) : value;
}

function round(value: number | undefined): number | null {
  return value == null ? null : Math.round(value * 100) / 100;
}

export function Csv_exportLogs(entries: ILogEntry[], sections: IMealSection[]): string {
  const names = new Map(sections.map((section) => [section.id, section.name]));
  const header = [
    ...LOG_COLUMNS,
    ...NUTRIENT_KEYS.map((key) => NUTRIENT_COLUMNS[key]),
    "estimated",
    "incomplete",
    "cooked",
  ];
  const rows = [...entries]
    .sort((a, b) => a.date.localeCompare(b.date) || a.at.localeCompare(b.at))
    .map((entry) => [
      Csv_safeCell(entry.id),
      entry.date,
      entry.at,
      Csv_safeCell(names.get(entry.sectionId) ?? entry.sectionId),
      Csv_safeCell(entry.name),
      entry.kind,
      Csv_safeCell(entry.refId ?? ""),
      round(entry.portion.servings),
      round(entry.portion.grams),
      ...NUTRIENT_KEYS.map((key) => round(entry.nutrients[key])),
      entry.estimated ? "yes" : "no",
      entry.unknown.map((key) => NUTRIENT_COLUMNS[key]).join(" "),
      entry.portion.cooked ? "yes" : "",
    ]);
  return CSV_toString([header, ...rows]);
}

export interface ICsvTable {
  columns: string[];
  rows: Record<string, string>[];
}

export function Csv_read(text: string): ICsvTable {
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^\uFEFF/, ""), {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });
  const columns = (parsed.meta.fields ?? []).filter((field) => field !== "");
  const rows = parsed.data.map((row) =>
    Object.fromEntries(columns.map((column) => [column, Csv_unsafeCell(String(row[column] ?? "").trim())]))
  );
  return { columns, rows };
}

function readNumber(value: string | undefined): number | undefined {
  if (value == null || value.trim() === "") {
    return undefined;
  }
  const parsed = Number(Amount_plainNumber(value));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

export interface ICsvImport<T> {
  items: T[];
  problems: string[];
}

export function Csv_importLogs(text: string, sections: IMealSection[], newId: () => string): ICsvImport<ILogEntry> {
  const table = Csv_read(text);
  const missing = ["date", "name"].filter((column) => !table.columns.includes(column));
  if (missing.length > 0) {
    return { items: [], problems: [`The file has no "${missing.join('" or "')}" column.`] };
  }
  const items: ILogEntry[] = [];
  const problems: string[] = [];
  table.rows.forEach((row, index) => {
    const line = index + 2;
    if (!LocalDay_isValid(row.date)) {
      problems.push(`Line ${line}: "${row.date}" isn't a date like 2026-01-31.`);
      return;
    }
    if (row.name === "") {
      problems.push(`Line ${line}: the name is empty.`);
      return;
    }
    items.push(logFromRow(row, sections, newId));
  });
  return { items, problems };
}

function logFromRow(row: Record<string, string>, sections: IMealSection[], newId: () => string): ILogEntry {
  const nutrients: INutrients = {};
  for (const key of NUTRIENT_KEYS) {
    const value = readNumber(row[NUTRIENT_COLUMNS[key]]);
    if (value != null) {
      nutrients[key] = value;
    }
  }
  const partly = (row.incomplete ?? "").split(" ");
  const section = sections.find(
    (candidate) => candidate.name.toLowerCase() === (row.meal ?? "").toLowerCase() || candidate.id === row.meal
  );
  const grams = readNumber(row.grams) || undefined;
  const servings = readNumber(row.servings) || 1;
  const kinds: ITargetKind[] = ["food", "recipe", "meal"];
  const kind = kinds.find((candidate) => candidate === row.kind);
  const at = Date.parse(row.time ?? "");
  const entry: ILogEntry = {
    id: /^[a-z0-9_-]{1,80}$/i.test(row.id ?? "") ? row.id : newId(),
    date: row.date,
    at: Number.isNaN(at) ? new Date(`${row.date}T12:00:00`).toISOString() : new Date(at).toISOString(),
    sectionId: section?.id ?? sections[0]?.id ?? "other",
    kind: kind ?? "quick",
    name: row.name,
    portion: grams == null ? { servings } : row.cooked === "yes" ? { grams, cooked: true } : { grams },
    nutrients,
    unknown: NUTRIENT_KEYS.filter((key) => nutrients[key] == null || partly.includes(NUTRIENT_COLUMNS[key])),
    estimated: row.estimated === "yes",
    via: "import",
  };
  if (kind != null && row.ref_id) {
    entry.refId = row.ref_id;
  }
  return entry;
}

export type IFoodField = "name" | "brand" | "barcode" | "grams" | "servingLabel" | "department" | INutrientKey;
export type IFoodMapping = Partial<Record<IFoodField, string>>;

const FIELD_GUESSES: Record<IFoodField, RegExp> = {
  name: /^(name|food|description|product[_ ]?name|item)$/i,
  brand: /^(brand|brands|brand[_ ]?owner)$/i,
  barcode: /^(barcode|code|upc|gtin|ean|gtin[_ ]?upc)$/i,
  grams: /(serving|portion).*(\bg\b|gram|weight)|^grams$|^serving_g$/i,
  servingLabel: /^(serving|serving[_ ]?(label|name|size|unit)|unit)$/i,
  department: /^(department|aisle|category)$/i,
  calories: /(calorie|kcal|energy)/i,
  protein: /protein/i,
  carbs: /carb/i,
  fat: /^(total[_ ]?)?fat([_ ]|\(|$)/i,
  fiber: /fib(er|re)/i,
  satFat: /sat/i,
};

export function Csv_guessMapping(columns: string[]): IFoodMapping {
  const mapping: IFoodMapping = {};
  const used = new Set<string>();
  for (const field of Object.keys(FIELD_GUESSES) as IFoodField[]) {
    const match = columns.find((column) => !used.has(column) && FIELD_GUESSES[field].test(column));
    if (match != null) {
      mapping[field] = match;
      used.add(match);
    }
  }
  return mapping;
}

export function Csv_importFoods(
  table: ICsvTable,
  mapping: IFoodMapping,
  basis: "100g" | "serving",
  newId: () => string,
  now: number
): ICsvImport<IFood> {
  const read = (row: Record<string, string>, field: IFoodField): string =>
    mapping[field] != null ? (row[mapping[field] as string] ?? "") : "";
  const items: IFood[] = [];
  const problems: string[] = [];
  if (mapping.name == null) {
    return { items, problems: ["Choose which column holds the food name."] };
  }
  table.rows.forEach((row, index) => {
    const name = read(row, "name");
    if (name === "") {
      problems.push(`Line ${index + 2}: the name is empty.`);
      return;
    }
    const nutrients: INutrients = {};
    for (const key of NUTRIENT_KEYS) {
      const value = readNumber(read(row, key));
      if (value != null) {
        nutrients[key] = value;
      }
    }
    const grams = readNumber(read(row, "grams"));
    const food: IFood = {
      id: newId(),
      name,
      source: "Imported from CSV",
      origin: "custom",
      per: basis,
      nutrients,
      dairy: Food_nameSuggestsDairy(name),
      updatedAt: now,
    };
    const optional = { brand: read(row, "brand"), barcode: read(row, "barcode"), department: read(row, "department") };
    Object.assign(food, Object.fromEntries(Object.entries(optional).filter(([, value]) => value !== "")));
    if (grams != null && grams > 0) {
      food.servingGrams = grams;
    }
    if (read(row, "servingLabel") !== "") {
      food.servingLabel = read(row, "servingLabel");
    }
    items.push(food);
  });
  return { items, problems };
}
