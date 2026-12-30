import { IFood, IPortion } from "./types";

const FRACTIONS: [number, string][] = [
  [1 / 8, "⅛"],
  [1 / 4, "¼"],
  [1 / 3, "⅓"],
  [3 / 8, "⅜"],
  [1 / 2, "½"],
  [5 / 8, "⅝"],
  [2 / 3, "⅔"],
  [3 / 4, "¾"],
  [7 / 8, "⅞"],
];

const FRACTION_VALUES: Record<string, number> = Object.fromEntries(FRACTIONS.map(([value, text]) => [text, value]));

const ML_PER_UNIT: Record<string, number> = {
  ml: 1,
  l: 1000,
  tsp: 4.92892,
  tbsp: 14.7868,
  "fl oz": 29.5735,
  cup: 236.588,
};

const GRAMS_PER_UNIT: Record<string, number> = {
  g: 1,
  kg: 1000,
  oz: 28.3495,
  lb: 453.592,
};

export const VOLUME_UNITS = Object.keys(ML_PER_UNIT);
export const WEIGHT_UNITS = Object.keys(GRAMS_PER_UNIT);

const UNIT_ALIASES: Record<string, string> = {
  teaspoon: "tsp",
  teaspoons: "tsp",
  tablespoon: "tbsp",
  tablespoons: "tbsp",
  cups: "cup",
  gram: "g",
  grams: "g",
  kilogram: "kg",
  kilograms: "kg",
  ounce: "oz",
  ounces: "oz",
  pound: "lb",
  pounds: "lb",
  lbs: "lb",
  milliliter: "ml",
  milliliters: "ml",
  liter: "l",
  liters: "l",
  cans: "can",
  slices: "slice",
  items: "item",
};

export function Amount_unit(raw: string): string {
  const unit = raw.trim().toLowerCase();
  return UNIT_ALIASES[unit] ?? unit;
}

export function Amount_kind(unit: string | null): "volume" | "weight" | "other" {
  if (unit == null) {
    return "other";
  }
  if (ML_PER_UNIT[unit] != null) {
    return "volume";
  }
  return GRAMS_PER_UNIT[unit] != null ? "weight" : "other";
}

export function Amount_toGrams(amount: number, unit: string | null, food?: IFood): number | undefined {
  if (unit == null) {
    return undefined;
  }
  if (GRAMS_PER_UNIT[unit] != null) {
    return amount * GRAMS_PER_UNIT[unit];
  }
  if (ML_PER_UNIT[unit] != null) {
    return food?.gramsPerMl != null ? amount * ML_PER_UNIT[unit] * food.gramsPerMl : undefined;
  }
  if (unit === "item") {
    return food?.gramsPerItem != null ? amount * food.gramsPerItem : undefined;
  }
  const portion = food?.portions?.find((candidate) => candidate.label.toLowerCase() === unit);
  return portion != null ? amount * portion.grams : undefined;
}

export function Amount_convert(amount: number, from: string, to: string, food?: IFood): number | undefined {
  if (from === to) {
    return amount;
  }
  if (ML_PER_UNIT[from] != null && ML_PER_UNIT[to] != null) {
    return (amount * ML_PER_UNIT[from]) / ML_PER_UNIT[to];
  }
  const grams = Amount_toGrams(amount, from, food);
  if (grams == null) {
    return undefined;
  }
  if (GRAMS_PER_UNIT[to] != null) {
    return grams / GRAMS_PER_UNIT[to];
  }
  if (ML_PER_UNIT[to] != null) {
    return food?.gramsPerMl ? grams / food.gramsPerMl / ML_PER_UNIT[to] : undefined;
  }
  if (to === "item") {
    return food?.gramsPerItem ? grams / food.gramsPerItem : undefined;
  }
  return undefined;
}

export function Amount_convertibleUnits(unit: string | null, food?: IFood): string[] {
  if (unit == null) {
    return [];
  }
  const candidates = [...VOLUME_UNITS, ...WEIGHT_UNITS, "item"];
  return candidates.filter((candidate) => candidate === unit || Amount_convert(1, unit, candidate, food) != null);
}

function trimNumber(value: number): string {
  if (value >= 100) {
    return String(Math.round(value));
  }
  const digits = value >= 10 ? 1 : 2;
  return String(Number(value.toFixed(digits)));
}

export function Amount_format(value: number, unit?: string | null): string {
  if (!Number.isFinite(value)) {
    return "";
  }
  if (unit === "g" || unit === "ml" || unit === "kg" || unit === "l") {
    return trimNumber(value);
  }
  const whole = Math.floor(value + 0.02);
  const rest = value - whole;
  if (Math.abs(rest) < 0.03) {
    return whole === 0 ? trimNumber(value) : String(whole);
  }
  const nearest = FRACTIONS.find(([fraction]) => Math.abs(fraction - rest) < 0.022);
  if (nearest != null) {
    return whole === 0 ? nearest[1] : `${whole}${nearest[1]}`;
  }
  return trimNumber(value);
}

export function Amount_parse(raw: string): number | undefined {
  const text = raw.trim().replace(",", ".");
  if (text === "") {
    return undefined;
  }
  const mixed = text.match(/^(\d+(?:\.\d+)?)?\s*([⅛¼⅓⅜½⅝⅔¾⅞])$/);
  if (mixed != null) {
    return Number(mixed[1] ?? 0) + FRACTION_VALUES[mixed[2]];
  }
  const slash = text.match(/^(?:(\d+)\s+)?(\d+)\s*\/\s*(\d+)$/);
  if (slash != null) {
    const denominator = Number(slash[3]);
    return denominator === 0 ? undefined : Number(slash[1] ?? 0) + Number(slash[2]) / denominator;
  }
  if (!/^\d*\.?\d+$/.test(text) && !/^\d+\.$/.test(text)) {
    return undefined;
  }
  return Number(text);
}

const PLURALS: Record<string, string> = { cup: "cups", can: "cans", slice: "slices", leaf: "leaves", scoop: "scoops" };

export function Amount_unitLabel(unit: string | null, amount: number): string {
  if (unit == null || unit === "item" || unit === "to taste") {
    return "";
  }
  return amount > 1.02 && PLURALS[unit] != null ? PLURALS[unit] : unit;
}

export function Portion_label(portion: IPortion, servingLabel: string = "serving"): string {
  if (portion.grams != null) {
    return `${Amount_format(portion.grams, "g")} g`;
  }
  const servings = portion.servings ?? 1;
  const text = Amount_format(servings);
  return `${text} ${servingLabel}${servings > 1.02 ? "s" : ""}`;
}
