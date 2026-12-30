import Papa from "papaparse";
import { Food_nameSuggestsDairy } from "./foods";
import { Search_score, Search_words } from "./foodSearch";
import { Nutrients_known } from "./nutrients";
import { IFood, IFoodPortion, INutrientKey, INutrients } from "./types";

export const OPEN_FOOD_FACTS_CREDIT = "Open Food Facts contributors, Open Database License (ODbL)";
export const LIBRARY_LIMIT = 20000;

const USDA_NUMBERS: [string, INutrientKey][] = [
  ["208", "calories"],
  ["958", "calories"],
  ["957", "calories"],
  ["203", "protein"],
  ["205", "carbs"],
  ["204", "fat"],
  ["291", "fiber"],
  ["606", "satFat"],
];

interface IUsdaNutrient {
  nutrient?: { number?: string | number };
  nutrientNumber?: string | number;
  amount?: number;
  value?: number;
}

interface IUsdaPortion {
  gramWeight?: number;
  amount?: number;
  modifier?: string;
  portionDescription?: string;
  measureUnit?: { name?: string };
}

interface IUsdaFood {
  fdcId?: number;
  description?: string;
  brandOwner?: string;
  brandName?: string;
  gtinUpc?: string;
  foodNutrients?: IUsdaNutrient[];
  foodPortions?: IUsdaPortion[];
  servingSize?: number;
  servingSizeUnit?: string;
}

export function Usda_food(raw: IUsdaFood): IFood | undefined {
  if (raw.fdcId == null || !raw.description) {
    return undefined;
  }
  const nutrients: INutrients = {};
  for (const [number, key] of USDA_NUMBERS) {
    if (nutrients[key] != null) {
      continue;
    }
    const row = raw.foodNutrients?.find((item) => String(item.nutrient?.number ?? item.nutrientNumber) === number);
    const value = row?.amount ?? row?.value;
    if (Nutrients_known(value)) {
      nutrients[key] = value;
    }
  }
  const brand = raw.brandName ?? raw.brandOwner;
  const food: IFood = {
    id: `usda-${raw.fdcId}`,
    name: raw.description,
    source: "USDA FoodData Central",
    fdcId: raw.fdcId,
    origin: "usda",
    nutrients,
    dairy: Food_nameSuggestsDairy(`${raw.description} ${brand ?? ""}`),
  };
  if (brand) {
    food.brand = brand;
  }
  if (raw.gtinUpc) {
    food.barcode = raw.gtinUpc;
  }
  if (raw.servingSizeUnit?.toLowerCase().startsWith("ml")) {
    food.per = "100ml";
  }
  const portions = (raw.foodPortions ?? [])
    .map(usdaPortion)
    .filter((portion): portion is IFoodPortion => portion != null);
  if (Nutrients_known(raw.servingSize) && raw.servingSize > 0) {
    food.servingGrams = raw.servingSize;
  }
  if (portions.length > 0) {
    food.portions = portions.slice(0, 6);
  }
  return food;
}

function usdaPortion(portion: IUsdaPortion): IFoodPortion | undefined {
  if (!Nutrients_known(portion.gramWeight) || portion.gramWeight <= 0) {
    return undefined;
  }
  const unit = portion.measureUnit?.name;
  const words = [
    unit != null && unit !== "undetermined" ? unit : "",
    portion.modifier ?? portion.portionDescription ?? "",
  ];
  const label = words.filter((word) => word !== "").join(", ");
  return { label: `${portion.amount ?? 1} ${label || "portion"}`.trim(), grams: portion.gramWeight };
}

export function Usda_parse(text: string): IFood[] {
  const json = JSON.parse(text) as Record<string, unknown> | unknown[];
  const list = Array.isArray(json) ? json : Object.values(json).find((value) => Array.isArray(value));
  if (!Array.isArray(list)) {
    throw new Error("This isn't a USDA FoodData Central JSON download.");
  }
  const foods = list.map((raw) => Usda_food(raw as IUsdaFood)).filter((food): food is IFood => food != null);
  if (foods.length === 0) {
    throw new Error("No foods were found in this file.");
  }
  return foods.slice(0, LIBRARY_LIMIT);
}

interface IOffProduct {
  code?: string;
  product_name?: string;
  brands?: string;
  serving_quantity?: number | string;
  serving_size?: string;
  allergens_tags?: string[];
  nutriments?: Record<string, unknown>;
}

const OFF_FIELDS: Record<INutrientKey, string> = {
  calories: "energy-kcal_100g",
  protein: "proteins_100g",
  carbs: "carbohydrates_100g",
  fat: "fat_100g",
  fiber: "fiber_100g",
  satFat: "saturated-fat_100g",
};

function offNutrients(read: (field: string) => unknown): INutrients {
  const nutrients: INutrients = {};
  for (const key of Object.keys(OFF_FIELDS) as INutrientKey[]) {
    const raw = read(OFF_FIELDS[key]);
    const value = raw === "" || raw == null ? NaN : Number(raw);
    if (Nutrients_known(value)) {
      nutrients[key] = value;
    }
  }
  return nutrients;
}

export function Off_food(product: IOffProduct): IFood | undefined {
  if (!product.code || !product.product_name) {
    return undefined;
  }
  const food: IFood = {
    id: `off-${product.code}`,
    name: product.product_name,
    source: OPEN_FOOD_FACTS_CREDIT,
    origin: "off",
    barcode: product.code,
    nutrients: offNutrients((field) => product.nutriments?.[field]),
    dairy: product.allergens_tags?.includes("en:milk") || Food_nameSuggestsDairy(product.product_name),
  };
  if (product.brands) {
    food.brand = product.brands;
  }
  const grams = Number(product.serving_quantity);
  if (Nutrients_known(grams) && grams > 0) {
    food.servingGrams = grams;
  }
  return food;
}

export function Off_row(columns: string[], cells: string[]): IFood | undefined {
  const read = (name: string): string => cells[columns.indexOf(name)] ?? "";
  const nutriments = Object.fromEntries(Object.values(OFF_FIELDS).map((field) => [field, read(field)]));
  return Off_food({
    code: read("code"),
    product_name: read("product_name"),
    brands: read("brands"),
    serving_quantity: read("serving_quantity"),
    allergens_tags: `${read("allergens")},${read("allergens_en")}`.toLowerCase().includes("milk") ? ["en:milk"] : [],
    nutriments,
  });
}

function splitCsvLine(line: string): string[] {
  return Papa.parse<string[]>(line, { delimiter: "," }).data[0] ?? [];
}

export async function Off_readExport(
  chunks: AsyncIterable<string>,
  filter: string,
  onProgress?: (kept: number, read: number) => void
): Promise<{ foods: IFood[]; truncated: boolean }> {
  const words = Search_words(filter);
  const foods: IFood[] = [];
  let columns: string[] | undefined;
  let separator = "\t";
  let rest = "";
  let read = 0;
  const take = (line: string): void => {
    if (columns == null) {
      separator = line.includes("\t") ? "\t" : ",";
      const header = line.replace(/^\uFEFF/, "");
      columns = separator === "," ? splitCsvLine(header) : header.split(separator);
      if (!columns.includes("code") || !columns.includes("product_name")) {
        throw new Error("This isn't an Open Food Facts export. It needs code and product_name columns.");
      }
      return;
    }
    read += 1;
    const cells = separator === "," ? splitCsvLine(line) : line.split(separator);
    const food = line === "" ? undefined : Off_row(columns, cells);
    if (
      food != null &&
      food.nutrients.calories != null &&
      Search_score(`${food.name} ${food.brand ?? ""}`, words) > 0
    ) {
      foods.push(food);
    }
  };
  for await (const chunk of chunks) {
    const lines = (rest + chunk).split(/\r?\n/);
    rest = lines.pop() ?? "";
    for (const line of lines) {
      take(line);
      if (foods.length >= LIBRARY_LIMIT) {
        return { foods, truncated: true };
      }
    }
    onProgress?.(foods.length, read);
  }
  if (rest !== "") {
    take(rest);
  }
  return { foods, truncated: false };
}

export function Barcode_clean(raw: string): string | undefined {
  const digits = raw.replace(/[\s-]/g, "");
  return /^\d{8,14}$/.test(digits) ? digits : undefined;
}

export function Barcode_find(foods: IFood[], barcode: string): IFood | undefined {
  const trimmed = barcode.replace(/^0+/, "");
  return foods.find(
    (food) => food.deletedAt == null && food.barcode != null && food.barcode.replace(/^0+/, "") === trimmed
  );
}

export async function Off_lookup(fetcher: typeof fetch, barcode: string): Promise<IFood | undefined> {
  const fields = "code,product_name,brands,serving_quantity,serving_size,allergens_tags,nutriments";
  const response = await fetcher(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=${fields}`,
    { credentials: "omit", referrerPolicy: "no-referrer" }
  );
  if (response.status === 404) {
    return undefined;
  }
  if (!response.ok) {
    throw new Error(`Open Food Facts answered with ${response.status}. Try again later.`);
  }
  const json = (await response.json()) as { status?: number; product?: IOffProduct };
  return json.product != null ? Off_food({ ...json.product, code: json.product.code ?? barcode }) : undefined;
}

export async function Usda_search(fetcher: typeof fetch, query: string, apiKey: string): Promise<IFood[]> {
  const params = new URLSearchParams({ query, pageSize: "25", api_key: apiKey });
  const response = await fetcher(`https://api.nal.usda.gov/fdc/v1/foods/search?${params}`, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) {
    throw new Error(
      response.status === 403 ? "USDA didn't accept this key." : `USDA answered with ${response.status}.`
    );
  }
  const json = (await response.json()) as { foods?: IUsdaFood[] };
  return (json.foods ?? []).map(Usda_food).filter((food): food is IFood => food != null);
}
