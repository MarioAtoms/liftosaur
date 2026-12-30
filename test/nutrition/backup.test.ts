import "mocha";
import { expect } from "chai";
import {
  Backup_export,
  Backup_exportRecipe,
  Backup_planMerge,
  Backup_planReplace,
  Backup_read,
  Backup_summary,
  Backup_validate,
  INutritionBackup,
} from "../../src/nutrition/backup";
import { Csv_exportLogs, Csv_guessMapping, Csv_importFoods, Csv_importLogs, Csv_read } from "../../src/nutrition/csv";
import { Diary_quickAdd } from "../../src/nutrition/diary";
import { Barcode_clean, Barcode_find, Off_food, Off_readExport, Usda_parse } from "../../src/nutrition/foodSources";
import {
  Grocery_build,
  Grocery_customItem,
  Grocery_groups,
  Grocery_itemText,
  Grocery_text,
  Grocery_toggleStaple,
  GROCERY_DEFAULTS,
} from "../../src/nutrition/grocery";
import { Plan_addRotation, Plan_forDay, Plan_grocerySources } from "../../src/nutrition/mealPlan";
import { Store_create } from "../../src/nutrition/store";
import { Seed_writes } from "../../src/nutrition/seed";
import { counter, food, memoryDb, seededStore } from "./utils/nutritionTestUtils";

const NOON = new Date(2026, 0, 15, 12, 30).getTime();

function readBackup(value: unknown): INutritionBackup {
  const result = Backup_read(JSON.stringify(value));
  if (!result.success) {
    throw new Error(result.errors.join("\n"));
  }
  return result.backup;
}

describe("Nutrition seed", () => {
  it("adds the 44 recipes once and never touches edits, favorites or deletions again", async () => {
    const db = memoryDb();
    const first = Store_create(db);
    const data = await first.open();
    expect(Object.keys(data.recipes)).to.have.length(44);
    const [a, b, c] = Object.values(data.recipes);
    await first.commit([
      { store: "recipes", key: a.id, value: { ...a, name: "Edited", favorite: true } },
      { store: "recipes", key: b.id, value: { ...b, deletedAt: 1 } },
      { store: "recipes", key: c.id, value: undefined },
    ]);
    const later = await Store_create(db).open();
    expect(later.recipes[a.id]).to.deep.include({ name: "Edited", favorite: true });
    expect(later.recipes[b.id].deletedAt).to.equal(1);
    expect(later.recipes[c.id]).to.equal(undefined);
    expect(Seed_writes(db.raw.meta.meta)).to.eql([]);
  });

  it("adds only what a later version of the app brings", () => {
    const writes = Seed_writes({ seededRecipes: [], seededFoods: ["egg"], seededMeals: ["usual-white-rice"] });
    const keys = (store: string): string[] => writes.filter((write) => write.store === store).map((write) => write.key);
    expect(keys("foods")).to.not.include("egg");
    expect(keys("meals")).to.eql(["usual-orgain-smoothie"]);
  });
});

describe("Nutrition backup", () => {
  it("restores everything on an empty device and changes nothing the second time", async () => {
    const { store, data } = await seededStore();
    const entry = Diary_quickAdd(
      { name: "Soup", nutrients: { calories: 90 }, sectionId: "lunch", date: "2026-01-15" },
      "e1",
      NOON
    );
    const recipe = { ...data.recipes["rkp-01-huevos-rancheros-with-black-beans"], favorite: true, updatedAt: 5 };
    await store.commit([
      { store: "logs", key: "e1", value: entry },
      { store: "recipes", key: recipe.id, value: recipe },
      { store: "tags", key: "t1", value: { id: "t1", name: "Shaker", location: "", enabled: true, createdAt: 1 } },
    ]);
    await store.updateSettings({ setupDone: true, haptics: false });
    const backup = readBackup(Backup_export(store.get()!, NOON));

    const other = await seededStore();
    const plan = Backup_planMerge(other.data, backup);
    expect(plan.counts.logs.added).to.equal(1);
    expect(plan.counts.recipes).to.deep.include({ added: 0, updated: 1, same: 43 });
    await other.store.commit(plan.writes, { keepStamps: true });
    const restored = other.store.get()!;
    expect(restored.logs).to.eql(store.get()!.logs);
    expect(restored.recipes[recipe.id].favorite).to.equal(true);
    expect(restored.settings.haptics).to.equal(false);
    const again = Backup_planMerge(restored, backup);
    expect(again.writes.filter((write) => write.store !== "meta")).to.eql([]);
  });

  it("keeps newer edits on the device when merging, and swaps everything when replacing", async () => {
    const { store, data } = await seededStore();
    const old = readBackup(Backup_export(data, NOON));
    const id = "rkp-02-chickpea-and-spinach-shakshuka";
    const entry = Diary_quickAdd({ name: "Soup", nutrients: {}, sectionId: "lunch", date: "2026-01-15" }, "e1", NOON);
    await store.commit([
      { store: "recipes", key: id, value: { ...data.recipes[id], name: "Mine", updatedAt: 9 } },
      { store: "logs", key: "e1", value: entry },
    ]);
    await store.commit(Backup_planMerge(store.get()!, old).writes);
    expect(store.get()!.recipes[id].name).to.equal("Mine");
    const replace = Backup_planReplace(store.get()!, old);
    expect(replace.counts.logs.removed).to.equal(1);
    await store.commit(replace.writes);
    expect(store.get()!.logs).to.eql({});
    expect(store.get()!.recipes[id].name).to.not.equal("Mine");
  });

  it("refuses damaged, foreign and newer files before writing anything", () => {
    expect(Backup_read("{").success).to.equal(false);
    expect(Backup_read("[]").success).to.equal(false);
    expect(Backup_validate({ history: [], programs: [] }).success).to.equal(false);
    const file = (data: unknown, schemaVersion: number = 1): unknown => ({
      format: "strength-and-honor-nutrition",
      schemaVersion,
      data,
    });
    expect(Backup_validate(file({}, 2)).success).to.equal(false);
    expect(Backup_validate(file({ logs: { a: { name: "x" } } })).success).to.equal(false);
    expect(Backup_validate(file({ foods: { a: { name: "x", nutrients: { calories: "9" } } } })).success).to.equal(
      false
    );
    expect(Backup_validate(file({ recipes: { a: { name: "x", servings: 0 } } })).success).to.equal(false);
    expect(
      Backup_read(
        '{"format":"strength-and-honor-nutrition","schemaVersion":1,"data":{"foods":{"__proto__":{"name":"x","nutrients":{}}}}}'
      ).success
    ).to.equal(false);
    expect(Backup_validate(file({})).success).to.equal(true);
  });

  it("shares one recipe without the diary", async () => {
    const { store, data } = await seededStore();
    const shared = Backup_exportRecipe(data, {
      ...data.recipes["rkp-39-garlic-sesame-edamame"],
      id: "new",
      favorite: true,
    });
    const backup = readBackup(shared);
    expect(Object.keys(backup.data)).to.eql(["recipes", "foods"]);
    await store.commit(Backup_planMerge(data, backup).writes);
    expect(store.get()!.recipes.new.favorite).to.equal(undefined);
  });

  it("sums up days for another app without meal names", async () => {
    const { store } = await seededStore();
    const entry = Diary_quickAdd(
      { name: "Soup", nutrients: { calories: 90 }, sectionId: "lunch", date: "2026-01-15" },
      "e1",
      NOON
    );
    await store.commit([{ store: "logs", key: "e1", value: entry }]);
    const text = JSON.stringify(
      Backup_summary(store.get()!, "2026-01-10", "2026-01-16", new Set(["2026-01-15"]), NOON)
    );
    expect(text).to.contain('"calories":90,"protein":null');
    expect(text).to.contain('"workout":true');
    expect(text).to.not.contain("Soup");
  });
});

describe("Nutrition CSV", () => {
  it("round-trips the diary, quotes and all, and defuses formulas", async () => {
    const { data } = await seededStore();
    const names = ['=HYPERLINK("x")', "+1", "-2", "@cmd", 'Beans, "best"\nones', "Plain"];
    const entries = names.map((name, index) =>
      Diary_quickAdd(
        { name, nutrients: { calories: index, protein: 1.5 }, sectionId: "dinner", date: "2026-01-15" },
        `e${index}`,
        NOON
      )
    );
    const csv = Csv_exportLogs(entries, data.settings.sections);
    expect(csv).to.contain(`'=HYPERLINK`);
    expect(csv.split("\n").some((line) => /(^|,)"?[=+@]/.test(line))).to.equal(false);
    const back = Csv_importLogs(csv, data.settings.sections, counter());
    expect(back.problems).to.eql([]);
    expect(back.items.map((entry) => entry.name)).to.eql(names);
    expect(back.items.map((entry) => entry.id)).to.eql(entries.map((entry) => entry.id));
    expect(back.items[2]).to.deep.include({ sectionId: "dinner", unknown: ["carbs", "fat", "fiber", "satFat"] });
  });

  it("names the lines it can't read", async () => {
    const { data } = await seededStore();
    const result = Csv_importLogs(
      "date,name\n2026-02-30,Soup\n2026-01-15,\n2026-01-15,Soup",
      data.settings.sections,
      counter()
    );
    expect(result.items).to.have.length(1);
    expect(result.problems).to.have.length(2);
    expect(Csv_importLogs("a,b\n1,2", data.settings.sections, counter()).problems[0]).to.contain("date");
  });

  it("guesses food columns and leaves blanks unknown", () => {
    const table = Csv_read(
      "Food,Brand,Serving (g),Calories,Protein (g),Total Carbohydrate,Total Fat,Saturated Fat,Dietary Fiber\nBar,Acme,40,150,10,,5,1,2"
    );
    const mapping = Csv_guessMapping(table.columns);
    expect(mapping).to.deep.include({ name: "Food", grams: "Serving (g)", fat: "Total Fat", satFat: "Saturated Fat" });
    const { items } = Csv_importFoods(table, mapping, "serving", counter(), NOON);
    expect(items[0]).to.deep.include({ name: "Bar", brand: "Acme", servingGrams: 40, per: "serving" });
    expect(items[0].nutrients).to.eql({ calories: 150, protein: 10, fat: 5, satFat: 1, fiber: 2 });
  });
});

describe("Nutrition food sources", () => {
  it("reads a USDA download and keeps missing values unknown", () => {
    const [milk] = Usda_parse(
      JSON.stringify({
        FoundationFoods: [
          {
            fdcId: 1,
            description: "Milk, whole",
            foodNutrients: [
              { nutrient: { number: "208" }, amount: 60 },
              { nutrient: { number: "203" }, amount: 3.2 },
            ],
            foodPortions: [{ amount: 1, gramWeight: 249, measureUnit: { name: "cup" } }],
          },
        ],
      })
    );
    expect(milk).to.deep.include({ id: "usda-1", dairy: true, nutrients: { calories: 60, protein: 3.2 } });
    expect(milk.portions).to.eql([{ label: "1 cup", grams: 249 }]);
    expect(() => Usda_parse("{}")).to.throw("USDA");
  });

  it("reads an Open Food Facts product and a streamed export", async () => {
    const product = Off_food({
      code: "0012345678905",
      product_name: "Bar",
      nutriments: { "energy-kcal_100g": 400 },
      allergens_tags: ["en:milk"],
    });
    expect(product).to.deep.include({ barcode: "0012345678905", dairy: true, nutrients: { calories: 400 } });
    async function* chunks(): AsyncGenerator<string> {
      yield "code\tproduct_name\tbrands\tenergy-kcal_100g\tproteins_100g\n11111111\tOat bar\tAcme\t40";
      yield "0\t10\n22222222\tCola\tAcme\t42\t0\n33333333\t\t\t1\t1";
    }
    const { foods } = await Off_readExport(chunks(), "oat");
    expect(foods.map((item) => [item.name, item.nutrients.calories])).to.eql([["Oat bar", 400]]);
  });

  it("matches barcodes with or without leading zeros", () => {
    expect(Barcode_clean("0 12345-67890 5")).to.equal("012345678905");
    expect(Barcode_clean("12ab")).to.equal(undefined);
    expect(Barcode_find([food("a", {}, { barcode: "12345678905" })], "0012345678905")?.id).to.equal("a");
  });
});

describe("Nutrition grocery list", () => {
  it("combines the same food across recipes and compatible units", async () => {
    const { data } = await seededStore();
    const sources = [
      { recipeId: "rkp-20-chicken-and-broccoli-stir-fry", servings: 4 },
      { recipeId: "rkp-22-greek-lemon-chicken-bowls", servings: 8 },
    ];
    const list = Grocery_build(data, sources, GROCERY_DEFAULTS, undefined, NOON);
    const chicken = list.items.filter((item) => item.key === "food:chicken");
    expect(chicken).to.have.length(1);
    expect(chicken[0].quantities).to.have.length(1);
    expect(chicken[0].from).to.have.length(2);
    const garlic = Grocery_build(
      data,
      [
        { recipeId: "rkp-02-chickpea-and-spinach-shakshuka", servings: 2 },
        { recipeId: "rkp-28-red-lentil-curry-with-chicken", servings: 4 },
      ],
      GROCERY_DEFAULTS,
      undefined,
      NOON
    ).items.filter((item) => item.key === "food:garlic");
    expect(garlic).to.have.length(1);
  });

  it("rounds cans up and still shows what the recipes use", async () => {
    const { data } = await seededStore();
    const list = Grocery_build(
      data,
      [{ recipeId: "rkp-32-chicken-enchilada-bake", servings: 4 }],
      GROCERY_DEFAULTS,
      undefined,
      NOON
    );
    const beans = list.items.find((item) => item.key === "food:blackbean")!;
    expect(Grocery_itemText(beans)).to.equal("black beans: 1 can (15 oz) (recipes use ½)");
  });

  it("keeps dry and cooked rice apart unless asked, and labels the change", async () => {
    const { data } = await seededStore();
    const sources = [
      { recipeId: "rkp-13-japanese-chicken-mushroom-and-carrot-rice", servings: 4 },
      { recipeId: "rkp-20-chicken-and-broccoli-stir-fry", servings: 4 },
    ];
    const apart = Grocery_build(data, sources, GROCERY_DEFAULTS, undefined, NOON).items.map((item) => item.name);
    expect(apart).to.include.members(["dry white rice", "cooked white rice"]);
    const dry = Grocery_build(data, sources, { ...GROCERY_DEFAULTS, riceAsDry: true }, undefined, NOON).items;
    const rice = dry.filter((item) => /rice/.test(item.name));
    expect(rice).to.have.length(1);
    expect(rice[0].notes[0]).to.contain("cooked rice turned into dry rice");
  });

  it("skips optional lines, marks staples and keeps hand-added items", async () => {
    const { store, data } = await seededStore();
    const custom = Grocery_customItem("Foil", data.settings);
    const previous = { id: "current", items: [custom], updatedAt: 0 };
    const sources = [{ recipeId: "rkp-06-chinese-tomato-and-egg-breakfast-rice", servings: 2 }];
    const list = Grocery_build(data, sources, GROCERY_DEFAULTS, previous, NOON);
    expect(list.items.some((item) => item.key === "food:sugar" || item.name === "sugar")).to.equal(false);
    expect(list.items[0].name).to.equal("Foil");
    const oil = list.items.find((item) => item.key === "food:oil")!;
    await store.commit([{ store: "settings", key: "settings", value: Grocery_toggleStaple(oil, data.settings) }]);
    const next = Grocery_build(store.get()!, sources, GROCERY_DEFAULTS, undefined, NOON);
    expect(next.items.find((item) => item.key === "food:oil")!.have).to.equal(true);
    expect(Grocery_text(next, store.get()!.settings)).to.not.contain("oil");
    expect(Grocery_groups(next, store.get()!.settings)[0].department).to.equal("Produce");
  });

  it("builds a list from the meal plan without logging anything", async () => {
    const { store, data } = await seededStore();
    await store.commit(Plan_addRotation(data, "2026-01-12", counter()));
    const planned = store.get()!;
    expect(Plan_forDay(planned, "2026-01-12")).to.have.length(4);
    expect(Plan_addRotation(planned, "2026-01-12", counter("again"))).to.eql([]);
    expect(planned.logs).to.eql({});
    const sources = Plan_grocerySources(planned, "2026-01-12", "2026-01-18", 2);
    expect(sources.find((source) => source.recipeId.startsWith("rkp-38"))!.servings).to.equal(4);
  });
});
