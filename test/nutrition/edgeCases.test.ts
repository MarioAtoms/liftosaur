import "mocha";
import { expect } from "chai";
import { Amount_parse } from "../../src/nutrition/amounts";
import { AppBackup_split } from "../../src/nutrition/appBackupFile";
import {
  Backup_export,
  Backup_exportRecipe,
  Backup_planMerge,
  Backup_validate,
  INutritionBackup,
} from "../../src/nutrition/backup";
import { Csv_importLogs } from "../../src/nutrition/csv";
import {
  Diary_build,
  Diary_changePortion,
  Diary_lastPortion,
  Diary_refreshed,
  Diary_toMealItems,
} from "../../src/nutrition/diary";
import { Food_forPortion, Food_nameSuggestsDairy, Meal_forPortion } from "../../src/nutrition/foods";
import { FoodForm_from, FoodForm_read, FoodForm_usesByWeight } from "../../src/nutrition/foodForm";
import { EMPTY_RECIPE_FILTER, Search_recipes } from "../../src/nutrition/foodSearch";
import { Off_readExport } from "../../src/nutrition/foodSources";
import { Grocery_build, GROCERY_DEFAULTS, Grocery_toggleStaple } from "../../src/nutrition/grocery";
import { GroceryEdit_add, GroceryEdit_change } from "../../src/nutrition/groceryEdit";
import { INutritionLink } from "../../src/nutrition/links";
import { Log_plan } from "../../src/nutrition/logging";
import { Plan_eaten } from "../../src/nutrition/mealPlan";
import { NavStack_depth } from "../../src/nutrition/navStack";
import { PortionText_entryUnits, PortionText_start, PortionText_units } from "../../src/nutrition/portionText";
import { IQuickResult, QuickLog_run, QuickLog_undo, QuickLog_withPortion } from "../../src/nutrition/quickLog";
import {
  Draft_atOwnServings,
  Draft_deleteWrites,
  Draft_fromEntry,
  Draft_remove,
  Draft_rename,
  Draft_swap,
  Draft_update,
  Draft_versionWrites,
} from "../../src/nutrition/recipeDraft";
import {
  Ingredient_convert,
  Ingredient_fromFood,
  Ingredient_grams,
  Ingredient_scale,
  Ingredient_setAmount,
  Ingredient_swap,
  Ingredient_total,
  Recipe_batchGrams,
  Recipe_perServing,
  Recipe_scale,
} from "../../src/nutrition/recipes";
import { Settings_merge } from "../../src/nutrition/settings";
import { INutritionStore, Store_apply, Store_create } from "../../src/nutrition/store";
import { Target_parse } from "../../src/nutrition/targets";
import { IGroceryItem, IGroceryList, ILogEntry, INutritionData } from "../../src/nutrition/types";
import { counter, food, memoryDb, seededStore } from "./utils/nutritionTestUtils";

const NOON = new Date(2020, 0, 2, 12, 0).getTime();
const OATS = "rkp-10-chocolate-protein-overnight-oats";
const HUMMUS = "rkp-38-hummus-with-vegetables-and-pita";

function build(data: INutritionData, request: object, id: string = "e"): ILogEntry {
  const built = Diary_build(data, { via: "tap", ...request } as Parameters<typeof Diary_build>[1], id, NOON);
  if (built.type !== "entry") {
    throw new Error(built.type);
  }
  return built.entry;
}

function copyOf<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function quickContext(store: INutritionStore): Parameters<typeof QuickLog_run>[1] {
  return { store, now: () => NOON, newId: counter() };
}

describe("Nutrition foods known only by the serving", () => {
  const scoop = food("scoop", { calories: 100, protein: 20 }, { per: "serving", servingLabel: "scoop" });

  it("keeps servings in a recipe, also after a weight is added later", () => {
    const line = Ingredient_fromFood("i", scoop, { servings: 2 });
    expect(line.text).to.equal("2 scoops scoop");
    expect(Ingredient_total(line, { scoop }).nutrients.protein).to.equal(40);
    expect(Ingredient_total(Ingredient_scale(line, 2), { scoop }).nutrients.protein).to.equal(80);
    expect(Ingredient_total(line, { scoop: { ...scoop, servingGrams: 46 } }).nutrients.protein).to.equal(40);
  });

  it("shows unknown, not a huge number or zero, when a weight can't be turned into servings", async () => {
    const line = { ...Ingredient_fromFood("i", scoop, { servings: 1 }), parts: [{ foodId: "scoop", grams: 30 }] };
    expect(Ingredient_total(line, { scoop }).nutrients).to.eql({});
    expect(Food_forPortion(scoop, { grams: 200 }).unknown).to.include("protein");
    const { data } = await seededStore();
    const next = { ...data, foods: { ...data.foods, scoop } };
    const request = { kind: "food" as const, id: "scoop", portion: { grams: 200 }, via: "link" as const };
    expect(Diary_build(next, request, "e", NOON).type).to.equal("needs-portion");
    const logs = { a: { ...build(next, { kind: "food", id: "scoop" }), portion: { grams: 100 } } };
    expect(Diary_lastPortion({ ...next, logs }, "food", "scoop")).to.eql({ servings: 1 });
  });

  it("asks for a serving weight before a food used by weight changes to servings", async () => {
    const { data } = await seededStore();
    const uses = FoodForm_usesByWeight(data, "powder");
    expect(uses).to.be.greaterThan(1);
    const form = { ...FoodForm_from(data.foods.powder), per: "serving" as const, servingGrams: "" };
    expect(FoodForm_read(form, "powder", data.foods.powder, NOON, uses).success).to.equal(false);
    const weighed = FoodForm_read({ ...form, servingGrams: "30" }, "powder", data.foods.powder, NOON, uses);
    expect(weighed.success).to.equal(true);
  });

  it("doesn't offer a recipe by weight when one ingredient has no weight", async () => {
    const { data } = await seededStore();
    const recipe = data.recipes[OATS];
    const mixed = { ...recipe, ingredients: [...recipe.ingredients, Ingredient_fromFood("i", scoop, { servings: 1 })] };
    expect(Recipe_batchGrams(mixed)).to.equal(0);
    const next = { ...data, recipes: { ...data.recipes, [recipe.id]: mixed } };
    const request = { kind: "recipe" as const, id: recipe.id, portion: { grams: 100 }, via: "link" as const };
    expect(Diary_build(next, request, "e", NOON).type).to.equal("needs-portion");
  });
});

describe("Nutrition numbers typed with commas", () => {
  it("reads thousands and decimals apart", () => {
    expect(Amount_parse("2,500")).to.equal(2500);
    expect(Amount_parse("1,234,567.5")).to.equal(1234567.5);
    expect(Amount_parse("2,5")).to.equal(2.5);
    expect(Amount_parse("0,125")).to.equal(0.125);
    expect(Target_parse("1,000", "2,000")).to.eql({ min: 1000, max: 2000 });
    const csv = 'date,name,calories\n2020-01-02,Test,"1,200"';
    expect(Csv_importLogs(csv, [], counter()).items[0].nutrients.calories).to.equal(1200);
  });

  it("keeps an odd amount and exact nutrients when nothing is edited", () => {
    const units = [{ id: "serving", label: "servings" }];
    expect(PortionText_start(units, { servings: 0.35 }).text).to.equal("0.35");
    expect(PortionText_start(units, { servings: 1 / 3 }).text).to.equal("⅓");
    const tomato = food("tomato", { calories: 18.04, satFat: 0.028 });
    const saved = FoodForm_read({ ...FoodForm_from(tomato), name: "Tomato" }, "tomato", tomato, NOON);
    expect(saved.success && saved.food.nutrients).to.eql(tomato.nutrients);
  });
});

describe("Nutrition links with the wrong kind of amount", () => {
  it("asks instead of logging another amount", async () => {
    const { store } = await seededStore();
    const link: INutritionLink = { type: "log", id: "usual-orgain-smoothie", portion: { grams: 100 } };
    expect((await QuickLog_run(link, quickContext(store))).type).to.equal("needs-portion");
    const rice: INutritionLink = { type: "log", id: "usual-white-rice", portion: { servings: 2 } };
    expect((await QuickLog_run(rice, quickContext(store))).type).to.equal("needs-portion");
    expect(store.get()!.logs).to.eql({});
  });

  it("logs the first weight once, remembers it, and forgets a mistyped one on Undo", async () => {
    const { store } = await seededStore();
    const context = quickContext(store);
    const asked = await QuickLog_run({ type: "log", id: "usual-white-rice" }, context);
    const request = asked as Extract<IQuickResult, { type: "needs-portion" }>;
    const choice = { portion: { grams: 111 }, sectionId: "lunch" };
    const first = await QuickLog_withPortion(request, choice, context);
    const second = await QuickLog_withPortion(request, choice, context);
    expect(second.type === "logged" && second.duplicate).to.equal(true);
    expect(Object.keys(store.get()!.logs)).to.have.length(1);
    expect(store.get()!.meals["usual-white-rice"].defaultPortion).to.eql({ grams: 111 });
    await QuickLog_undo(first as Extract<IQuickResult, { type: "logged" }>, store);
    expect(store.get()!.logs).to.eql({});
    expect(store.get()!.meals["usual-white-rice"].defaultPortion).to.equal(undefined);
  });
});

describe("Nutrition restore on a phone where setup was skipped", () => {
  it("brings back targets, sections, the rice weight and changed entries", async () => {
    const old = await seededStore();
    await old.store.updateSettings({
      setupDone: true,
      targets: { default: { protein: { min: 1 } }, training: {}, walking: {}, rest: {} },
    });
    const meal = old.store.get()!.meals["usual-white-rice"];
    await old.store.commit([{ store: "meals", key: meal.id, value: { ...meal, defaultPortion: { grams: 111 } } }]);
    await old.store.commit([{ store: "days", key: "2020-01-02", value: { date: "2020-01-02", dayType: "rest" } }]);
    const file = copyOf(Backup_export(old.store.get()!, NOON));
    const phone = await seededStore();
    await phone.store.updateSettings({ setupDone: true });
    const read = Backup_validate(file);
    expect(read.success).to.equal(true);
    const usual = "usual-white-rice";
    const plan = Backup_planMerge(phone.store.get()!, (read as { backup: INutritionBackup }).backup);
    await phone.store.commit(plan.writes, { keepStamps: true });
    const restored = phone.store.get()!;
    expect(restored.settings.targets.default.protein).to.eql({ min: 1 });
    expect(restored.meals[usual].defaultPortion).to.eql({ grams: 111 });
    expect(restored.days["2020-01-02"].dayType).to.equal("rest");
    expect(plan.counts.recipes).to.eql({ added: 0, updated: 0, same: 44, removed: 0 });
  });

  it("brings back edits after the same meals were logged on the new phone first", async () => {
    const old = await seededStore();
    const recipe = { ...old.data.recipes[HUMMUS], favorite: true, notes: "Changed" };
    await old.store.commit([{ store: "recipes", key: HUMMUS, value: recipe }]);
    const phone = await seededStore();
    const request = { kind: "recipe" as const, id: HUMMUS, portion: { servings: 2 }, via: "tap" as const };
    const log = Log_plan(phone.store.get()!, request, { id: "a", now: NOON });
    await phone.store.commit(log.type === "write" ? log.writes : []);
    const plan = Backup_planMerge(phone.store.get()!, Backup_export(old.store.get()!, NOON));
    const undo = await phone.store.commit(plan.writes, { keepStamps: true });
    const restored = phone.store.get()!.recipes[HUMMUS];
    expect(restored).to.deep.include({ favorite: true, notes: "Changed", lastPortion: { servings: 2 } });
    await phone.store.commit(undo);
    expect(Backup_planMerge(phone.store.get()!, Backup_export(old.store.get()!, NOON)).counts.recipes.updated).to.equal(
      1
    );
  });

  it("fills in only targets when the person already changed other settings here", async () => {
    const old = await seededStore();
    await old.store.updateSettings({ targets: { default: { fat: { min: 1 } }, training: {}, walking: {}, rest: {} } });
    const phone = await seededStore();
    await phone.store.updateSettings({ setupDone: true, staples: ["test"] });
    const plan = Backup_planMerge(phone.store.get()!, Backup_export(old.store.get()!, NOON));
    await phone.store.commit(plan.writes, { keepStamps: true });
    expect(phone.store.get()!.settings.staples).to.eql(["test"]);
    expect(phone.store.get()!.settings.targets.default).to.eql({ fat: { min: 1 } });
  });

  it("leaves targets alone when this phone already has some", async () => {
    const { data } = await seededStore();
    const mine = Store_apply(data, [
      {
        store: "settings",
        key: "settings",
        value: { ...data.settings, targets: { ...data.settings.targets, default: { fat: { min: 1 } } } },
      },
    ]);
    const writes = Backup_planMerge(mine, Backup_export(data, NOON)).writes;
    expect(writes.some((write) => write.store === "settings")).to.equal(false);
  });
});

describe("Nutrition files that are damaged or not from here", () => {
  it("accepts its own full export", async () => {
    const { data } = await seededStore();
    expect(Backup_validate(copyOf(Backup_export(data, NOON)))).to.have.property("success", true);
  });

  it("falls back to defaults for settings it can't use", () => {
    const damaged = { sections: null, staples: "x", targets: { default: null }, theme: "pink", confirmMs: "5" };
    const { updatedAt: _updatedAt, ...settings } = Settings_merge(damaged);
    expect(settings).to.eql(Settings_merge(undefined));
    expect(Settings_merge({ theme: "dark" }).theme).to.equal("dark");
  });

  it("refuses broken rows, foreign ids and pictures from another site", async () => {
    const { data } = await seededStore();
    const base = copyOf(Backup_export(data, NOON));
    const list = { id: "current", items: [null], updatedAt: 1 };
    const broken = (change: object): boolean => {
      const read = Backup_validate({ ...base, data: { ...base.data, ...change } });
      return read.success && read.skipped.length === 1;
    };
    expect(broken({ grocery: { current: list } })).to.equal(true);
    expect(broken({ recipes: { other: data.recipes[HUMMUS] } })).to.equal(true);
    const photo = { ...data.recipes[HUMMUS], photo: "https://example.com/a.png" };
    expect(broken({ recipes: { [HUMMUS]: photo } })).to.equal(true);
    const own = { ...photo, photo: "data:image/jpeg;base64,AAAA" };
    expect(broken({ recipes: { [HUMMUS]: own } })).to.equal(false);
  });

  it("treats a recipe file as an addition, never a full replacement", async () => {
    const { data } = await seededStore();
    const read = Backup_validate(copyOf(Backup_exportRecipe(data, data.recipes[HUMMUS])));
    expect(read.success && read.backup.single).to.equal(true);
  });

  it("passes a file that isn't an object on, so the app can say it's wrong", () => {
    expect(AppBackup_split(null)).to.eql({ storage: null, nutrition: undefined });
  });
});

describe("Nutrition saves that overlap", () => {
  it("keeps both of two settings changed before the first is written", async () => {
    const db = memoryDb();
    const store = Store_create({
      ...db,
      write: async (writes) => {
        await new Promise((resolve) => setTimeout(resolve, 5));
        await db.write(writes);
      },
    });
    await store.open();
    const first = store.updateSettings({ confirmMs: 9000 });
    const second = store.updateSettings({ haptics: false });
    const reload = store.reload();
    await Promise.all([first, second, reload]);
    expect(store.get()!.settings).to.include({ confirmMs: 9000, haptics: false });
    expect((await db.load()).settings.settings).to.include({ confirmMs: 9000, haptics: false });
  });

  it("goes back to what is on the phone when a save fails", async () => {
    const { store, db } = await seededStore();
    db.failNextWrite = true;
    const failed = await store.updateSettings({ haptics: false }).catch(() => "failed");
    expect(failed).to.equal("failed");
    expect(store.get()!.settings.haptics).to.equal(true);
    expect(store.error()).to.contain("didn't save");
  });
});

describe("Nutrition numbers behind a change", () => {
  it("keeps hand-entered nutrition when the amount of a text ingredient is typed", () => {
    const line = { id: "i", text: "x", amount: null, unit: null, name: "x", department: "Other", parts: [] };
    const known = { ...line, nutrients: { calories: 100 } };
    const typed = Ingredient_setAmount(Ingredient_setAmount(known, 1, "item", {}), 12, "item", {});
    expect(typed.nutrients).to.eql({ calories: 100 });
  });

  it("adds up a book usual once its items or foods change", async () => {
    const { data } = await seededStore();
    const meal = data.meals["usual-orgain-smoothie"];
    expect(Meal_forPortion(meal, { servings: 1 }, data).nutrients.protein).to.equal(42);
    const items = meal.items.map((item) => (item.kind === "food" && item.servings ? { ...item, servings: 4 } : item));
    expect(Meal_forPortion({ ...meal, items }, { servings: 1 }, data).nutrients.protein).to.be.greaterThan(80);
    const powder = { ...data.foods["orgain-powder"], nutrients: { protein: 1 } };
    const foods = { ...data.foods, "orgain-powder": powder };
    expect(Meal_forPortion(meal, { servings: 1 }, { ...data, foods }).nutrients.protein).to.be.lessThan(5);
  });

  it("offers only servings for a recipe version that holds a food with no weight", async () => {
    const { data } = await seededStore();
    const powder = Ingredient_fromFood("i", data.foods["orgain-powder"], { servings: 1 });
    const recipe = { ...data.recipes[HUMMUS], ingredients: [powder] };
    expect(PortionText_units(data, "recipe", HUMMUS, recipe).map((unit) => unit.id)).to.eql(["serving"]);
    expect(PortionText_units(data, "recipe", HUMMUS).map((unit) => unit.id)).to.eql(["serving", "g"]);
  });

  it("lists weighed rice by its usual weight, or without an amount", async () => {
    const { data } = await seededStore();
    const options = { ...GROCERY_DEFAULTS, riceAsDry: true };
    const source = [{ mealId: "usual-white-rice", servings: 2 }];
    expect(Grocery_build(data, source, options, undefined, NOON).items[0].quantities).to.eql([]);
    const meal = { ...data.meals["usual-white-rice"], defaultPortion: { grams: 140 } };
    const next = Store_apply(data, [{ store: "meals", key: meal.id, value: meal }]);
    expect(Grocery_build(next, source, options, undefined, NOON).items[0].quantities[0].amount).to.be.closeTo(
      100,
      0.01
    );
  });

  it("keeps a CSV row with zero amounts readable and remembers partly unknown values", async () => {
    const { data } = await seededStore();
    const csv = "date,name,servings,grams,calories,incomplete\n2020-01-02,Water,0,0,0,calories";
    const [entry] = Csv_importLogs(csv, [], counter()).items;
    expect(entry.portion).to.eql({ servings: 1 });
    expect(entry.unknown).to.include("calories");
    const file = copyOf(Backup_export({ ...data, logs: { [entry.id]: entry } }, NOON));
    expect(Backup_validate(file)).to.deep.include({ success: true, skipped: [] });
  });
});

describe("Nutrition food names and exports", () => {
  it("spots dairy without false alarms on plant foods", () => {
    const dairy = ["Buttermilk", "Gouda", "Brie", "Skyr", "Chocolate milkshake", "Peanut butter ice cream", "Whey"];
    const free = [
      "Butter beans",
      "Almond milk",
      "Peanut butter",
      "Coconut milk yogurt",
      "Vegan cheddar",
      "Oat creamer",
    ];
    expect(dairy.filter((name) => !Food_nameSuggestsDairy(name))).to.eql([]);
    expect(free.filter(Food_nameSuggestsDairy)).to.eql([]);
  });

  it("reads a comma-separated export with commas inside names", async () => {
    async function* chunks(): AsyncGenerator<string> {
      yield 'code,product_name,energy-kcal_100g,proteins_100g\n12345678,"Bar, oat",400,10\n';
    }
    const { foods } = await Off_readExport(chunks(), "");
    expect(foods[0].name).to.equal("Bar, oat");
    expect(foods[0].nutrients).to.eql({ calories: 400, protein: 10 });
  });
});

describe("Nutrition versions, plans and saved meals", () => {
  async function withVersion(): Promise<INutritionData> {
    const { data } = await seededStore();
    const first = data.recipes[HUMMUS].ingredients[0];
    const draft = { ...data.recipes[HUMMUS], ingredients: [first] };
    return Store_apply(data, Draft_versionWrites(data, draft, { id: "v", name: "Mine", makeDefault: true }, NOON));
  }

  it("buys, logs and saves the version a person uses", async () => {
    const data = await withVersion();
    const list = Grocery_build(data, [{ recipeId: HUMMUS, servings: 1 }], GROCERY_DEFAULTS, undefined, NOON);
    expect(list.items).to.have.length(1);
    const entry = build(data, { kind: "recipe", id: HUMMUS });
    expect(entry.refId).to.equal("v");
    expect(Diary_toMealItems([entry], data)).to.eql([{ kind: "recipe", id: "v", servings: 1 }]);
    const refreshed = Diary_refreshed(entry, data);
    expect(refreshed?.nutrients).to.eql(entry.nutrients);
  });

  it("still lists a person's version when the original is deleted", async () => {
    const data = await withVersion();
    const deleted = Store_apply(data, Draft_deleteWrites(data, data.recipes[HUMMUS], NOON));
    const ids = Search_recipes(deleted, EMPTY_RECIPE_FILTER, "name").map((recipe) => recipe.id);
    expect(ids).to.include("v");
    expect(ids).to.not.include(HUMMUS);
  });

  it("keeps the numbers of a meal that was changed once", async () => {
    const { data } = await seededStore();
    const changed = { ...data.recipes[HUMMUS], ingredients: data.recipes[HUMMUS].ingredients.slice(1) };
    const entry = build(data, { kind: "recipe", id: HUMMUS, recipe: changed });
    const [item] = Diary_toMealItems([entry], data);
    expect(item).to.deep.include({ kind: "custom", nutrients: entry.nutrients, unknown: entry.unknown });
  });

  it("marks a planned meal as eaten once, whatever meal it was logged under", async () => {
    const { data } = await seededStore();
    const planned = (id: string, sectionId: string): object => ({
      store: "plan",
      key: id,
      value: { id, date: "2020-01-02", sectionId, recipeId: HUMMUS, servings: 1 },
    });
    const entry = build(data, { kind: "recipe", id: HUMMUS, sectionId: "snacks" });
    const next = Store_apply(data, [
      planned("a", "lunch"),
      planned("b", "dinner"),
      { store: "logs", key: "e", value: entry },
    ] as Parameters<typeof Store_apply>[1]);
    expect([...Plan_eaten(next, "2020-01-02")]).to.eql(["a"]);
  });

  it("logs a usual under the meal chosen for it", async () => {
    const { data } = await seededStore();
    const meal = { ...data.meals["usual-orgain-smoothie"], sectionId: "snacks" };
    const next = Store_apply(data, [{ store: "meals", key: meal.id, value: meal }]);
    expect(build(next, { kind: "meal", id: meal.id }).sectionId).to.equal("snacks");
    expect(build(next, { kind: "meal", id: meal.id, sectionId: "lunch" }).sectionId).to.equal("lunch");
  });

  it("changes the usual weight only when asked", async () => {
    const { data } = await seededStore();
    const meal = { ...data.meals["usual-white-rice"], defaultPortion: { grams: 111 } };
    const next = Store_apply(data, [{ store: "meals", key: meal.id, value: meal }]);
    const after = (makeUsual: boolean): unknown => {
      const request = { kind: "meal" as const, id: meal.id, portion: { grams: 222 }, via: "tap" as const };
      const plan = Log_plan(next, request, { id: "a", now: NOON, makeUsual });
      return Store_apply(next, plan.type === "write" ? plan.writes : []).meals[meal.id].defaultPortion;
    };
    expect(after(false)).to.eql({ grams: 111 });
    expect(after(true)).to.eql({ grams: 222 });
  });

  it("counts water and a cooked weight when a portion is weighed", async () => {
    const { data } = await seededStore();
    const line = { amount: 400, unit: "g", department: "Other", parts: [], text: "400 g water", name: "water" };
    const rice = Ingredient_fromFood("rice", data.foods.rice, { grams: 200 });
    const recipe = { ...data.recipes[HUMMUS], ingredients: [rice, { ...line, id: "water" }] };
    expect(Recipe_batchGrams(recipe)).to.equal(600);
    const cup = { ...line, id: "water", amount: 1, unit: "cup" };
    expect(Recipe_batchGrams({ ...recipe, ingredients: [rice, cup] })).to.be.closeTo(436.6, 0.1);
    const broth = { ...cup, name: "mystery broth" };
    expect(Recipe_batchGrams({ ...recipe, ingredients: [rice, broth] })).to.equal(0);
    expect(Recipe_batchGrams({ ...recipe, cookedGrams: 550 }, true)).to.equal(550);
    expect(Recipe_batchGrams(Recipe_scale({ ...recipe, cookedGrams: 550 }, recipe.servings * 2), true)).to.equal(1100);
  });

  it("never reads a cooked weight as a weight before cooking", async () => {
    const { data } = await seededStore();
    const raw = data.recipes[HUMMUS];
    const recipe = { ...raw, cookedGrams: Recipe_batchGrams(raw) / 2 };
    const own = Store_apply(data, [{ store: "recipes", key: recipe.id, value: recipe }]);
    const request = { kind: "recipe" as const, id: HUMMUS, via: "link" as const };
    const before = Diary_build(own, { ...request, portion: { grams: 100 } }, "a", NOON);
    const after = Diary_build(own, { ...request, portion: { grams: 100, cooked: true } }, "b", NOON);
    const calories = [before, after].map((row) => (row.type === "entry" ? row.entry.nutrients.calories! : 0));
    expect(calories[1]).to.be.closeTo(calories[0] * 2, 0.01);
    const oldEntry = (before as Extract<typeof before, { type: "entry" }>).entry;
    const toServing = Diary_changePortion(oldEntry, { servings: 1 })!;
    expect(toServing.nutrients.calories).to.be.closeTo(Recipe_perServing(raw, data.foods).nutrients.calories!, 0.01);
    const [first] = recipe.ingredients;
    expect(Draft_rename(first, "renamed").parts).to.eql(first.parts);
    expect(Draft_update(recipe, first.id, (item) => Draft_rename(item, "renamed")).cookedGrams).to.equal(
      recipe.cookedGrams
    );
    const changed = Draft_remove(recipe, recipe.ingredients.find((item) => item.parts.length > 0)!.id);
    const next = Store_apply(own, [{ store: "recipes", key: HUMMUS, value: changed }]);
    expect(Diary_build(next, { ...request, portion: { grams: 100, cooked: true } }, "c", NOON).type).to.equal(
      "needs-portion"
    );
  });

  it("changes only the weighed food when a mixed usual gets a new weight", async () => {
    const { data } = await seededStore();
    const rice = data.meals["usual-white-rice"];
    const meal = { ...rice, items: [...rice.items, { kind: "food" as const, id: "egg", grams: 100 }] };
    const own = Store_apply(data, [{ store: "meals", key: meal.id, value: meal }]);
    const request = { kind: "meal" as const, id: meal.id, via: "tap" as const };
    const entries = [111, 222].map((grams) => {
      const built = Diary_build(own, { ...request, portion: { grams } }, "a", NOON);
      return (built as Extract<typeof built, { type: "entry" }>).entry;
    });
    const edited = Diary_changePortion(entries[0], { grams: 222 })!;
    expect(edited.nutrients.calories).to.be.closeTo(entries[1].nutrients.calories!, 0.01);
    expect(edited.nutrients.protein).to.be.closeTo(entries[1].nutrients.protein!, 0.01);
  });

  it("corrects an old entry from what was logged, not from today's recipe", async () => {
    const { data } = await seededStore();
    const recipe = { ...data.recipes[HUMMUS], cookedGrams: 600 };
    const own = Store_apply(data, [{ store: "recipes", key: HUMMUS, value: recipe }]);
    const request = { kind: "recipe", id: HUMMUS, portion: { grams: 300, cooked: true } };
    const entry = build(own, request);
    const later = Store_apply(own, Draft_versionWrites(own, recipe, { id: "v", name: "v", makeDefault: true }, NOON));
    expect(PortionText_entryUnits(later, entry).map((unit) => unit.id)).to.eql(["serving", "cooked", "g"]);
    expect(Diary_changePortion(entry, { grams: 150, cooked: true })!.nutrients.calories).to.be.closeTo(
      entry.nutrients.calories! / 2,
      0.01
    );
    const { servingWeight: _servingWeight, ...bare } = entry;
    expect(Diary_changePortion(bare, { servings: 2 })).to.equal(undefined);
    expect(PortionText_entryUnits(later, bare).map((unit) => unit.id)).to.eql(["cooked"]);
  });

  it("forgets the cooked weight when a recipe with an unweighed food changes", async () => {
    const { data } = await seededStore();
    const powder = { ...food("powder", {}), per: "serving" as const };
    const base = { ...data.recipes[HUMMUS], cookedGrams: 600 };
    const recipe = { ...base, ingredients: [...base.ingredients, Ingredient_fromFood("p", powder, { servings: 1 })] };
    expect(Recipe_batchGrams(recipe)).to.equal(0);
    const eaten = recipe.ingredients.find((item) => item.parts.length > 0)!;
    expect(Draft_update(recipe, eaten.id, (item) => Ingredient_scale(item, 3)).cookedGrams).to.equal(undefined);
    expect(Draft_update(recipe, eaten.id, (item) => Draft_rename(item, "x")).cookedGrams).to.equal(600);
  });

  it("counts the grams you type for every ingredient of the book", async () => {
    const { data } = await seededStore();
    const lines = Object.values(data.recipes).flatMap((recipe) => recipe.ingredients);
    const inGrams = lines
      .filter((line) => line.parts.length === 1 && line.parts[0].grams > 0)
      .map((line) => Ingredient_convert(line, "g", data.foods[line.parts[0].foodId]))
      .filter((line) => line != null);
    expect(inGrams.length).to.be.greaterThan(300);
    const typed = inGrams.map((line) => Ingredient_grams(Ingredient_setAmount(line, 120, "g", data.foods)));
    expect(typed.filter((grams) => Math.abs(grams - 120) > 0.01)).to.eql([]);
  });

  it("gives every ingredient its amount back after a look in grams", async () => {
    const { data } = await seededStore();
    const lines = Object.values(data.recipes).flatMap((recipe) =>
      recipe.ingredients.filter((line) => line.amount != null)
    );
    const changed = lines.filter((line) => {
      const own = line.parts.length === 1 ? data.foods[line.parts[0].foodId] : undefined;
      const back =
        line.unit != null ? Ingredient_convert(Ingredient_convert(line, "g", own) ?? line, line.unit, own) : line;
      return back == null || Math.abs((back.amount ?? 0) - (line.amount ?? 0)) > 0.001 || back.parts !== line.parts;
    });
    expect(changed.map((line) => line.text)).to.eql([]);
  });

  it("adds every typed grocery item that isn't on the list yet", async () => {
    const { data } = await seededStore();
    const names = ["canned corn", "frozen corn", "ginger", "ground ginger", "Tomatoes", "tomato"];
    const items = names.reduce(
      (list, name) => ({ id: "current", updatedAt: NOON, items: GroceryEdit_add(list, name, data.settings) }),
      Grocery_build(data, [{ recipeId: HUMMUS, servings: 1 }], GROCERY_DEFAULTS, undefined, NOON)
    ).items;
    expect(items.filter((item) => item.custom).map((item) => item.name)).to.eql(names.slice(0, 5));
  });

  it("keeps a renamed item apart from the same name typed again", async () => {
    const { data } = await seededStore();
    const wrap = (items: IGroceryItem[]): IGroceryList => ({ id: "current", updatedAt: NOON, items });
    const first = GroceryEdit_add(undefined, "Milk", data.settings);
    const renamed = GroceryEdit_change(wrap(first), first[0].key, { name: "Oat milk" });
    const both = GroceryEdit_add(wrap(renamed), "Milk", data.settings);
    const list = Grocery_build(data, [{ recipeId: HUMMUS, servings: 1 }], GROCERY_DEFAULTS, wrap(both), NOON);
    expect(list.items.filter((item) => item.custom).map((item) => item.name)).to.eql(["Oat milk", "Milk"]);
  });

  it("keeps a staple you asked for on the list, and buys again what you had last week", async () => {
    const { data } = await seededStore();
    const source = [{ recipeId: HUMMUS, servings: 1 }];
    const [first, second] = Grocery_build(data, source, GROCERY_DEFAULTS, undefined, NOON).items;
    const own = { ...data, settings: Grocery_toggleStaple(first, data.settings) };
    const list = Grocery_build(own, source, GROCERY_DEFAULTS, undefined, NOON);
    expect(list.items.find((item) => item.key === first.key)?.have).to.equal(true);
    const items = list.items.map((item) => ({ ...item, have: item.key === second.key }));
    const again = Grocery_build(own, source, GROCERY_DEFAULTS, { ...list, items }, NOON).items;
    expect(again.filter((item) => item.have)).to.eql([]);
    expect(again.find((item) => item.key === second.key)?.quantities).to.eql(second.quantities);
  });

  it("lists a product apart from the food whose numbers it borrows", async () => {
    const { data } = await seededStore();
    const names = Object.values(data.recipes).map((recipe) => ({ recipeId: recipe.id, servings: 1 }));
    const list = Grocery_build(data, names, GROCERY_DEFAULTS, undefined, NOON);
    const found = list.items.map((item) => item.name);
    expect(found).to.include.members(["lemongrass paste", "salsa", "grated ginger", "gochujang"]);
  });

  it("keeps an ingredient for sharing out of your numbers after a swap", async () => {
    const { data } = await seededStore();
    const shared = { ...Ingredient_fromFood("s", data.foods.banana, { grams: 50 }), sharing: true };
    expect(Ingredient_swap(shared, data.foods.mango, { grams: 50 }).sharing).to.equal(true);
  });

  it("keeps your own recipe and foods when a shared recipe file comes in", async () => {
    const { data } = await seededStore();
    const foodId = data.recipes[HUMMUS].ingredients.flatMap((item) => item.parts)[0].foodId;
    const theirs = Store_apply(data, [
      { store: "recipes", key: HUMMUS, value: { ...data.recipes[HUMMUS], notes: "theirs", updatedAt: NOON + 9 } },
      {
        store: "foods",
        key: foodId,
        value: { ...data.foods[foodId], nutrients: { calories: 1 }, updatedAt: NOON + 9 },
      },
    ]);
    const mine = Store_apply(data, [
      { store: "recipes", key: HUMMUS, value: { ...data.recipes[HUMMUS], notes: "mine", updatedAt: NOON } },
    ]);
    const read = Backup_validate(JSON.parse(JSON.stringify(Backup_exportRecipe(theirs, theirs.recipes[HUMMUS]))));
    const { backup } = read as Extract<typeof read, { success: true }>;
    const after = Store_apply(mine, Backup_planMerge(mine, backup).writes);
    expect(after.recipes[HUMMUS]).to.eql(mine.recipes[HUMMUS]);
    expect(after.foods[foodId]).to.eql(mine.foods[foodId]);
    const added = Object.values(after.recipes).filter((recipe) => mine.recipes[recipe.id] == null);
    expect(added.map((recipe) => recipe.notes)).to.eql(["theirs"]);
    const again = Backup_planMerge(after, backup);
    expect([again.counts.recipes.added, again.counts.recipes.updated]).to.eql([0, 0]);
  });

  it("changes only the edited ingredient of a scaled recipe", async () => {
    const { data } = await seededStore();
    const recipe = data.recipes[HUMMUS];
    const shown = Recipe_scale(recipe, recipe.servings * 2);
    const [first] = shown.ingredients;
    const changed = Draft_swap(shown, first.id, data.foods.tofu, { grams: 100 });
    const own = Draft_atOwnServings(recipe, shown, changed);
    expect(own.ingredients.slice(1)).to.eql(recipe.ingredients.slice(1));
    expect(own.ingredients[0].parts).to.eql([{ foodId: "tofu", grams: 50 }]);
  });

  it("makes a recipe from a weighed usual and from more than one serving", async () => {
    const { data } = await seededStore();
    const rice = build(data, { kind: "meal", id: "usual-white-rice", portion: { grams: 200 } });
    const fromRice = Draft_fromEntry(rice, "r", data, NOON);
    expect(fromRice.ingredients[0].parts[0].grams).to.equal(200);
    const smoothie = build(data, { kind: "meal", id: "usual-orgain-smoothie", portion: { servings: 2 } });
    const doubled = Draft_fromEntry(smoothie, "s", data, NOON);
    expect(Recipe_perServing(doubled, data.foods).nutrients).to.eql(smoothie.nutrients);
    const single = data.meals["usual-orgain-smoothie"].items.find((item) => item.kind === "food" && item.grams != null);
    const grams = (single as { grams: number }).grams;
    expect(doubled.ingredients.some((item) => item.parts[0].grams === grams * 2)).to.equal(true);
  });

  it("puts a bought item back on the list when a recipe needs more of it", async () => {
    const { data } = await seededStore();
    const source = [{ recipeId: HUMMUS, servings: 2 }];
    const list = Grocery_build(data, source, GROCERY_DEFAULTS, undefined, NOON);
    const bought = { ...list, items: list.items.map((item) => ({ ...item, checked: true })) };
    const more = Grocery_build(data, source, GROCERY_DEFAULTS, bought, NOON);
    expect(more.items.some((item) => item.checked)).to.equal(false);
    expect(more.items.map((item) => item.quantities)).to.eql(list.items.map((item) => item.quantities));
    const twice = Grocery_build(data, [...source, ...source], GROCERY_DEFAULTS, bought, NOON);
    const doubled = Grocery_build(data, [...source, ...source], GROCERY_DEFAULTS, undefined, NOON);
    expect(twice.items.map((item) => item.quantities)).to.eql(doubled.items.map((item) => item.quantities));
  });

  it("counts one step back for each screen, and one more to reach Today", () => {
    expect(NavStack_depth([{ name: "today" }])).to.equal(1);
    expect(NavStack_depth([{ name: "recipes" }, { name: "recipe", id: "a" }])).to.equal(3);
  });
});
