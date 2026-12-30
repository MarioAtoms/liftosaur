import "mocha";
import { expect } from "chai";
import { AppBackup_split } from "../../src/nutrition/appBackupFile";
import { Transfer_export, Transfer_plan } from "../../src/nutrition/appBackupTransfer";
import { CheckIn_url } from "../../src/nutrition/checkIn";
import { FoodForm_from, FoodForm_read } from "../../src/nutrition/foodForm";
import {
  GroceryEdit_add,
  GroceryEdit_csv,
  GroceryEdit_moveDepartment,
  GroceryEdit_write,
} from "../../src/nutrition/groceryEdit";
import { Log_plan } from "../../src/nutrition/logging";
import { NavStack_forScreen, NavStack_pop, NavStack_push, NavStack_tab } from "../../src/nutrition/navStack";
import { NutrientForm_read, NutrientForm_text } from "../../src/nutrition/nutrientForm";
import { PortionText_parse, PortionText_step, PortionText_units } from "../../src/nutrition/portionText";
import {
  Draft_deleteWrites,
  Draft_differences,
  Draft_fromEntry,
  Draft_isChanged,
  Draft_original,
  Draft_swap,
  Draft_versionWrites,
} from "../../src/nutrition/recipeDraft";
import { Recipe_perServing } from "../../src/nutrition/recipes";
import { Section_minute, Section_move, Section_remove, Section_time } from "../../src/nutrition/sectionEdit";
import { Settings_defaults } from "../../src/nutrition/settings";
import { Store_apply } from "../../src/nutrition/store";
import { TagText_target } from "../../src/nutrition/tagText";
import { IGroceryList } from "../../src/nutrition/types";
import { counter, seededStore } from "./utils/nutritionTestUtils";

const NOON = new Date(2020, 0, 2, 12, 0).getTime();
const CHICKEN_RICE = "rkp-14-chinese-ginger-chicken-and-broccoli-rice";

describe("Nutrition logging from a screen", () => {
  it("asks for the rice weight once, then remembers it with its name", async () => {
    const { store, data } = await seededStore();
    const request = { kind: "meal" as const, id: "usual-white-rice", via: "tap" as const };
    expect(Log_plan(data, request, { id: "a", now: NOON }).type).to.equal("needs-portion");
    const first = Log_plan(
      data,
      { ...request, portion: { grams: 111 } },
      { id: "a", now: NOON, savePortionAs: "Bowl" }
    );
    expect(first.type).to.equal("write");
    await store.commit(first.type === "write" ? first.writes : []);
    const meal = store.get()!.meals["usual-white-rice"];
    expect(meal.defaultPortion).to.eql({ grams: 111 });
    expect(meal.portions).to.eql([{ name: "Bowl", grams: 111 }]);
    const again = Log_plan(store.get()!, request, { id: "b", now: NOON });
    expect(again.type === "write" && again.entry.portion).to.eql({ grams: 111 });
  });

  it("keeps the usual weight when another weight is logged later", async () => {
    const { store } = await seededStore();
    for (const [id, grams] of [["a", 111] as const, ["b", 222] as const]) {
      const request = { kind: "meal" as const, id: "usual-white-rice", portion: { grams }, via: "tap" as const };
      const plan = Log_plan(store.get()!, request, { id, now: NOON });
      await store.commit(plan.type === "write" ? plan.writes : []);
    }
    const meal = store.get()!.meals["usual-white-rice"];
    expect(meal.defaultPortion).to.eql({ grams: 111 });
    expect(meal.lastPortion).to.eql({ grams: 222 });
  });

  it("mentions rice twice only until the person agrees", async () => {
    const { store, data } = await seededStore();
    const bowl = Log_plan(data, { kind: "recipe", id: CHICKEN_RICE, via: "tap" }, { id: "a", now: NOON });
    await store.commit(bowl.type === "write" ? bowl.writes : []);
    const rice = { kind: "meal" as const, id: "usual-white-rice", portion: { grams: 100 }, via: "tap" as const };
    expect(Log_plan(store.get()!, rice, { id: "b", now: NOON }).type).to.equal("rice");
    expect(Log_plan(store.get()!, rice, { id: "b", now: NOON, riceOk: true }).type).to.equal("write");
  });

  it("logs a changed recipe once without touching the recipe or its last portion", async () => {
    const { data } = await seededStore();
    const recipe = data.recipes[CHICKEN_RICE];
    const ingredient = recipe.ingredients.find((item) => item.parts[0]?.foodId === "chicken")!;
    const changed = Draft_swap(recipe, ingredient.id, data.foods.tofu, { grams: 100 });
    const plan = Log_plan(
      data,
      { kind: "recipe", id: recipe.id, recipe: changed, portion: { servings: 1 }, via: "tap" },
      { id: "a", now: NOON }
    );
    expect(plan.type === "write" && plan.writes).to.have.length(1);
    expect(plan.type === "write" && plan.entry.adjusted).to.equal(true);
    const expected = Recipe_perServing(changed, data.foods).nutrients.protein;
    expect(plan.type === "write" && plan.entry.nutrients.protein).to.be.closeTo(expected!, 0.001);
  });
});

describe("Nutrition recipe drafts", () => {
  it("saves a version as the default, compares it and clears the default on delete", async () => {
    const { data } = await seededStore();
    const recipe = data.recipes[CHICKEN_RICE];
    const chicken = recipe.ingredients.find((item) => item.parts[0]?.foodId === "chicken")!;
    const draft = Draft_swap(recipe, chicken.id, data.foods.tofu, { grams: 100 });
    const saved = Store_apply(
      data,
      Draft_versionWrites(data, draft, { id: "v1", name: "Tofu", makeDefault: true }, NOON)
    );
    expect(saved.recipes[recipe.id].defaultVersionId).to.equal("v1");
    expect(saved.recipes[recipe.id].ingredients).to.eql(recipe.ingredients);
    const difference = Draft_differences(saved.recipes[recipe.id], saved.recipes.v1);
    expect(difference.removed).to.eql([chicken.text]);
    expect(difference.added).to.have.length(1);
    const deleted = Store_apply(saved, Draft_deleteWrites(saved, saved.recipes.v1, NOON));
    expect(deleted.recipes[recipe.id].defaultVersionId).to.equal(undefined);
    expect(deleted.recipes.v1.deletedAt).to.equal(NOON);
  });

  it("knows when a book recipe was changed and gives the original back", async () => {
    const { data } = await seededStore();
    const recipe = { ...data.recipes[CHICKEN_RICE], favorite: true };
    expect(Draft_isChanged(recipe)).to.equal(false);
    const renamed = { ...recipe, name: "Test name" };
    expect(Draft_isChanged(renamed)).to.equal(true);
    expect(Draft_original(renamed)).to.include({ name: recipe.name, favorite: true });
  });

  it("turns a logged meal into a recipe with the same numbers", async () => {
    const { data } = await seededStore();
    const plan = Log_plan(data, { kind: "meal", id: "usual-orgain-smoothie", via: "tap" }, { id: "a", now: NOON });
    const entry = plan.type === "write" ? plan.entry : undefined;
    const recipe = Draft_fromEntry(entry!, "r1", data, NOON);
    expect(recipe.ingredients.length).to.be.greaterThan(0);
    expect(Recipe_perServing(recipe, data.foods).nutrients.protein).to.equal(entry!.nutrients.protein);
  });
});

describe("Nutrition amounts typed by a person", () => {
  it("offers only units with a known weight and reads fractions and ounces", async () => {
    const { data } = await seededStore();
    expect(PortionText_units(data, "meal", "usual-orgain-smoothie").map((unit) => unit.id)).to.eql(["serving"]);
    expect(PortionText_units(data, "meal", "usual-white-rice").map((unit) => unit.id)).to.eql(["g", "oz"]);
    expect(PortionText_units(data, "food", "orgain-powder").map((unit) => unit.id)).to.not.include("g");
    expect(PortionText_parse("1 1/2", "serving")).to.eql({ servings: 1.5 });
    expect(PortionText_parse("2", "oz")!.grams).to.be.closeTo(56.7, 0.1);
    expect(PortionText_parse("0", "g")).to.equal(undefined);
    expect(PortionText_parse("abc", "g")).to.equal(undefined);
    expect(PortionText_step("100", "g", 1)).to.equal("125");
    expect(PortionText_step("0.5", "serving", -1)).to.equal("½");
  });

  it("leaves an empty nutrient unknown", () => {
    const form = { ...NutrientForm_text({ protein: 3 }), fat: "0" };
    expect(NutrientForm_read(form)).to.eql({ protein: 3, fat: 0 });
  });

  it("checks a custom food before saving it", () => {
    const form = FoodForm_from(undefined);
    expect(FoodForm_read(form, "f", undefined, NOON).success).to.equal(false);
    const named = { ...form, name: "Test bar", nutrients: NutrientForm_text({ protein: 1 }) };
    expect(FoodForm_read({ ...named, barcode: "12" }, "f", undefined, NOON).success).to.equal(false);
    const saved = FoodForm_read({ ...named, barcode: "0000 0000" }, "f", undefined, NOON);
    expect(saved.success && saved.food).to.deep.include({ id: "f", barcode: "00000000", origin: "custom" });
  });
});

describe("Nutrition grocery edits", () => {
  it("adds, reuses and exports items with safe cells", () => {
    const settings = Settings_defaults();
    const one = GroceryEdit_add(undefined, "=Test item", settings);
    const list = GroceryEdit_write(one, NOON).value as IGroceryList;
    expect(GroceryEdit_add(list, "=test item", settings)).to.have.length(1);
    expect(GroceryEdit_csv(list, settings)).to.contain("'=Test item");
  });

  it("moves a department and stops at the ends", () => {
    const settings = { ...Settings_defaults(), departments: ["A", "B", "C"] };
    expect(GroceryEdit_moveDepartment(settings, "C", -1)).to.eql(["A", "C", "B"]);
    expect(GroceryEdit_moveDepartment(settings, "A", -1)).to.eql(["A", "B", "C"]);
  });
});

describe("Nutrition meals of the day", () => {
  it("reads times and moves entries when a meal of the day is removed", async () => {
    const { store, data } = await seededStore();
    expect(Section_minute("07:30")).to.equal(450);
    expect(Section_minute("25:00")).to.equal(undefined);
    expect(Section_time(450)).to.equal("07:30");
    expect(Section_move(data.settings.sections, "lunch", -1)[0].id).to.equal("lunch");
    const plan = Log_plan(
      data,
      { kind: "meal", id: "usual-orgain-smoothie", sectionId: "snacks", via: "tap" },
      { id: "a", now: NOON }
    );
    await store.commit(plan.type === "write" ? plan.writes : []);
    const next = Store_apply(store.get()!, Section_remove(store.get()!, "snacks", "dinner", NOON));
    expect(next.logs.a.sectionId).to.equal("dinner");
    expect(next.settings.sections.map((section) => section.id)).to.not.include("snacks");
  });
});

describe("Nutrition navigation", () => {
  it("starts a tab over, ignores a repeat and leaves from Today", () => {
    const stack = NavStack_push([{ name: "recipes" }], { name: "recipe", id: "a" });
    expect(NavStack_push(stack, { name: "recipe", id: "a" })).to.equal(stack);
    expect(NavStack_tab(stack)).to.equal("recipes");
    expect(NavStack_push(stack, { name: "today" })).to.eql([{ name: "today" }]);
    expect(NavStack_pop(stack)).to.eql([{ name: "recipes" }]);
    expect(NavStack_pop([{ name: "recipes" }])).to.eql([{ name: "today" }]);
    expect(NavStack_pop([{ name: "today" }])).to.eql([]);
    expect(NavStack_forScreen("nfc")).to.eql([{ name: "more" }, { name: "nfc" }]);
  });
});

describe("Nutrition check-in link", () => {
  const settings = { enabled: true, baseUrl: "https://example.com/app/", kind: "attribute" as const, value: "meal" };

  it("sends only the generic check-in", () => {
    expect(CheckIn_url(settings)).to.equal("https://example.com/app/log?a=meal");
    expect(CheckIn_url({ ...settings, kind: "task", value: "t 1" })).to.equal("https://example.com/app/log?task=t+1");
  });

  it("stays off until it is switched on with an https site", () => {
    expect(CheckIn_url({ ...settings, enabled: false })).to.equal(undefined);
    expect(CheckIn_url({ ...settings, baseUrl: "javascript:alert(1)" })).to.equal(undefined);
    expect(CheckIn_url({ ...settings, baseUrl: "" })).to.equal(undefined);
  });
});

describe("Nutrition in the full app backup", () => {
  it("separates nutrition from the workout file and finds none in an old one", () => {
    expect(AppBackup_split({ version: "1", history: [], nutrition: { a: 1 } })).to.eql({
      storage: { version: "1", history: [] },
      nutrition: { a: 1 },
    });
    expect(AppBackup_split({ version: "1" }).nutrition).to.equal(undefined);
  });

  it("restores into an empty phone and keeps newer entries on a used one", async () => {
    const used = await seededStore();
    const plan = Log_plan(
      used.data,
      { kind: "meal", id: "usual-orgain-smoothie", via: "tap" },
      { id: counter()(), now: NOON }
    );
    await used.store.commit(plan.type === "write" ? plan.writes : []);
    const file = JSON.parse(JSON.stringify(await Transfer_export(used.store)));
    const fresh = await seededStore();
    const restore = await Transfer_plan(file, fresh.store);
    expect(restore.success && restore.logs).to.equal(1);
    if (restore.success) {
      await restore.apply();
    }
    expect(fresh.store.get()!.logs).to.eql(used.store.get()!.logs);
    const again = await Transfer_plan(file, fresh.store);
    expect(again.success && again.logs).to.equal(0);
    expect((await Transfer_plan({ format: "other" }, fresh.store)).success).to.equal(false);
  });
});

describe("Nutrition tag descriptions", () => {
  it("says what a tag does, and when its meal is gone", async () => {
    const { data } = await seededStore();
    const action = { type: "log" as const, kind: "meal" as const, id: "usual-orgain-smoothie" };
    expect(TagText_target({ ...action, portion: { servings: 2 } }, data)).to.contain("2 servings");
    expect(TagText_target({ ...action, id: "gone" }, data)).to.contain("was deleted");
    expect(TagText_target(undefined, data)).to.equal("Nothing assigned yet");
  });
});
