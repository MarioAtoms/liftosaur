import "mocha";
import { expect } from "chai";
import {
  Diary_build,
  Diary_bySection,
  Diary_changePortion,
  Diary_copy,
  Diary_day,
  Diary_quickAdd,
  Diary_refreshed,
  Diary_riceWarning,
  Diary_sectionAt,
  Diary_sum,
  Diary_toMealItems,
} from "../../src/nutrition/diary";
import { LocalDay_add, LocalDay_monthGrid, LocalDay_of, LocalDay_range } from "../../src/nutrition/localDay";
import { Report_build } from "../../src/nutrition/reports";
import { Settings_defaults, Settings_resetGroup } from "../../src/nutrition/settings";
import { Suggestion_list } from "../../src/nutrition/suggestions";
import {
  Target_dayType,
  Target_forType,
  Target_parse,
  Target_remaining,
  Target_startingCarbsAndFat,
  Target_status,
} from "../../src/nutrition/targets";
import { ILogEntry, INutritionData } from "../../src/nutrition/types";
import { counter, food, seededStore } from "./utils/nutritionTestUtils";

const NOON = new Date(2026, 0, 15, 12, 30).getTime();

function entryOf(data: INutritionData, kind: "recipe" | "food" | "meal", id: string, portion?: object): ILogEntry {
  const built = Diary_build(data, { kind, id, portion, via: "tap" }, `${id}-entry`, NOON);
  if (built.type !== "entry") {
    throw new Error(built.type);
  }
  return built.entry;
}

describe("Nutrition diary", () => {
  it("logs fractional portions and picks the section by time", async () => {
    const { data } = await seededStore();
    const entry = entryOf(data, "recipe", "rkp-39-garlic-sesame-edamame", { servings: 1.5 });
    expect(entry.nutrients.protein).to.be.closeTo(19.91 * 1.5, 0.1);
    expect(entry.sectionId).to.equal("lunch");
    expect(entry.date).to.equal("2026-01-15");
    const at = (hour: number): string => Diary_sectionAt(data.settings.sections, new Date(2026, 0, 15, hour).getTime());
    expect([1, 7, 12, 18, 22].map(at)).to.eql(["snacks", "breakfast", "lunch", "dinner", "snacks"]);
  });

  it("logs the smoothie in one tap and asks for the rice weight the first time", async () => {
    const { store, data } = await seededStore();
    expect(entryOf(data, "meal", "usual-orgain-smoothie").nutrients.protein).to.equal(42);
    const request = { kind: "meal" as const, id: "usual-white-rice", via: "tap" as const };
    expect(Diary_build(data, request, "x", NOON).type).to.equal("needs-portion");
    expect(entryOf(data, "meal", "usual-white-rice", { grams: 200 }).nutrients.calories).to.equal(260);
    const rice = { ...data.meals["usual-white-rice"], defaultPortion: { grams: 150 } };
    await store.commit([{ store: "meals", key: rice.id, value: rice }]);
    expect(entryOf(store.get()!, "meal", "usual-white-rice").nutrients.calories).to.equal(195);
  });

  it("keeps the logged numbers when the recipe or food changes later", async () => {
    const { store, data } = await seededStore();
    const entry = entryOf(data, "food", "banana", { grams: 118 });
    await store.commit([{ store: "logs", key: entry.id, value: entry }]);
    const banana = { ...data.foods.banana, nutrients: { calories: 500 } };
    await store.commit([{ store: "foods", key: "banana", value: banana }]);
    const after = store.get()!;
    expect(after.logs[entry.id].nutrients.calories).to.be.closeTo(105, 0.1);
    expect(Diary_refreshed(after.logs[entry.id], after)?.nutrients.calories).to.be.closeTo(590, 0.1);
  });

  it("rescales the saved numbers when a portion is edited", async () => {
    const { data } = await seededStore();
    const entry = entryOf(data, "food", "ricecooked", { grams: 100 });
    expect(Diary_changePortion(entry, { grams: 250 }, data).nutrients.calories).to.equal(325);
    expect(Diary_changePortion(entry, { servings: 2 }, data)).to.equal(entry);
  });

  it("undoes adding, editing and deleting", async () => {
    const { store, data } = await seededStore();
    const entry = entryOf(data, "food", "egg", { grams: 50 });
    const undoAdd = await store.commit([{ store: "logs", key: entry.id, value: entry }]);
    const undoDelete = await store.commit([{ store: "logs", key: entry.id, value: undefined }]);
    expect(store.get()!.logs).to.eql({});
    await store.commit(undoDelete);
    expect(store.get()!.logs[entry.id].name).to.equal(entry.name);
    await store.commit(undoAdd);
    expect(store.get()!.logs).to.eql({});
  });

  it("doesn't show an entry that failed to save", async () => {
    const { store, db, data } = await seededStore();
    const entry = entryOf(data, "food", "egg", { grams: 50 });
    db.failNextWrite = true;
    let message = "";
    await store.commit([{ store: "logs", key: entry.id, value: entry }]).catch((error) => (message = error.message));
    expect(message).to.equal("Storage is full");
    expect(store.get()!.logs).to.eql({});
    expect(store.error()).to.contain("Storage is full");
  });

  it("copies a day with new ids and leaves the first day alone", async () => {
    const { data } = await seededStore();
    const entries = [entryOf(data, "food", "egg", { grams: 50 }), entryOf(data, "food", "banana", { grams: 118 })];
    const copies = Diary_copy(entries, "2026-01-16", counter("copy"), NOON);
    expect(copies.map((entry) => entry.id)).to.eql(["copy-1", "copy-2"]);
    expect(copies.map((entry) => entry.date)).to.eql(["2026-01-16", "2026-01-16"]);
    expect(entries[0].date).to.equal("2026-01-15");
    expect(Diary_sum(copies)).to.eql(Diary_sum(entries));
  });

  it("keeps entries visible when their section is hidden or gone", async () => {
    const { data } = await seededStore();
    const entry = { ...entryOf(data, "food", "egg", { grams: 50 }), sectionId: "brunch" };
    const rows = Diary_bySection(data.settings.sections, [entry]);
    expect(rows[rows.length - 1].entries).to.eql([entry]);
  });

  it("shows unknown values from a quick add", () => {
    const entry = Diary_quickAdd(
      { name: "", nutrients: { calories: 300, protein: 20 }, sectionId: "lunch", date: "2026-01-15" },
      "q",
      NOON
    );
    expect(entry.name).to.equal("Quick add");
    expect(entry.unknown).to.eql(["carbs", "fat", "fiber", "satFat"]);
  });

  it("notices rice that a recipe already includes, once per meal, and can be switched off", async () => {
    const { store, data } = await seededStore();
    const stirFry = entryOf(data, "recipe", "rkp-20-chicken-and-broccoli-stir-fry");
    await store.commit([{ store: "logs", key: stirFry.id, value: stirFry }]);
    const request = { kind: "meal" as const, id: "usual-white-rice", date: stirFry.date, sectionId: "lunch" };
    expect(Diary_riceWarning(store.get()!, request)?.name).to.equal("Chicken and Broccoli Stir-Fry");
    expect(Diary_riceWarning(store.get()!, { ...request, sectionId: "dinner" })).to.equal(undefined);
    await store.updateSettings({ riceWarning: false });
    expect(Diary_riceWarning(store.get()!, request)).to.equal(undefined);
  });

  it("turns logged entries into a saved meal", async () => {
    const { data } = await seededStore();
    const items = Diary_toMealItems([
      entryOf(data, "food", "egg", { grams: 50 }),
      entryOf(data, "recipe", "rkp-38-hummus-with-vegetables-and-pita", { servings: 2 }),
    ]);
    expect(items).to.eql([
      { kind: "food", id: "egg", grams: 50 },
      { kind: "recipe", id: "rkp-38-hummus-with-vegetables-and-pita", servings: 2 },
    ]);
  });
});

describe("Nutrition days", () => {
  it("steps over daylight-saving changes and month ends", () => {
    expect(LocalDay_add("2026-03-07", 1)).to.equal("2026-03-08");
    expect(LocalDay_add("2026-03-08", 1)).to.equal("2026-03-09");
    expect(LocalDay_add("2026-11-01", 1)).to.equal("2026-11-02");
    expect(LocalDay_range("2026-02-27", "2026-03-02")).to.have.length(4);
    expect(new Set(LocalDay_monthGrid("2026-03-15", true)).size).to.equal(42);
  });

  it("starts a new day at local midnight", () => {
    expect(LocalDay_of(new Date(2026, 0, 15, 23, 59, 59))).to.equal("2026-01-15");
    expect(LocalDay_of(new Date(2026, 0, 16, 0, 0, 0))).to.equal("2026-01-16");
  });
});

describe("Nutrition targets", () => {
  it("ships with no targets, no schedule and no dairy setting", () => {
    const settings = Settings_defaults();
    expect(Object.values(settings.targets)).to.eql([{}, {}, {}, {}]);
    expect(new Set(settings.schedule)).to.eql(new Set(["default"]));
    expect(settings.dairyFreeFirst).to.equal(false);
    expect(Target_forType(settings, "training")).to.eql({});
  });

  it("uses the day type, the schedule, a finished workout and a manual choice in the right order", async () => {
    const { store } = await seededStore();
    const schedule = Settings_defaults().schedule.map((type, index) => (index === 4 ? ("walking" as const) : type));
    await store.updateSettings({
      schedule,
      targets: {
        default: { protein: { min: 11 }, calories: { max: 22 } },
        training: { calories: { max: 33 } },
        walking: {},
        rest: {},
      },
    });
    const data = store.get()!;
    expect(Target_dayType(data, "2026-01-15", new Set())).to.equal("walking");
    expect(Target_dayType(data, "2026-01-15", new Set(["2026-01-15"]))).to.equal("training");
    const overridden = { ...data, days: { "2026-01-15": { date: "2026-01-15", dayType: "rest" as const } } };
    expect(Target_dayType(overridden, "2026-01-15", new Set(["2026-01-15"]))).to.equal("rest");
    expect(Target_forType(data.settings, "training")).to.eql({ protein: { min: 11 }, calories: { max: 33 } });
  });

  it("reads single values and ranges and explains what is left", () => {
    expect(Target_parse("10", "")).to.eql({ min: 10 });
    expect(Target_parse("20", "10")).to.eql({ min: 10, max: 20 });
    expect(Target_parse("", "abc")).to.equal(undefined);
    expect(Target_remaining(4, { min: 10, max: 20 }, "protein")).to.equal("6 g to go");
    expect(Target_remaining(25, { min: 10, max: 20 }, "protein")).to.equal("5 g over");
    expect(Target_remaining(5, { max: 20 }, "satFat")).to.equal("15 g left");
    expect(Target_status(15, { min: 10, max: 20 })).to.equal("in");
  });

  it("calculates starting carbs and fat only when calories and protein are set", () => {
    expect(Target_startingCarbsAndFat({ calories: { min: 1000 } })).to.equal(undefined);
    const start = Target_startingCarbsAndFat({ calories: { min: 1000 }, protein: { min: 50 } })!;
    expect(start.carbs!.min! * 4 + start.fat!.min! * 9 + 200).to.be.closeTo(1000, 5);
  });

  it("resets one settings group and leaves the rest", () => {
    const changed = { ...Settings_defaults(), haptics: false, staples: ["rice"] };
    const reset = Settings_resetGroup(changed, "logging");
    expect(reset.haptics).to.equal(true);
    expect(reset.staples).to.eql(["rice"]);
  });
});

describe("Nutrition reports", () => {
  it("leaves days without food and excluded days out of the averages", async () => {
    const { store } = await seededStore();
    const add = (date: string, calories: number): { store: "logs"; key: string; value: ILogEntry } => {
      const entry = Diary_quickAdd({ name: "x", nutrients: { calories }, sectionId: "lunch", date }, date, NOON);
      return { store: "logs", key: date, value: entry };
    };
    await store.commit([add("2026-01-12", 100), add("2026-01-14", 300), add("2026-01-15", 9000)]);
    await store.commit([{ store: "days", key: "2026-01-15", value: { date: "2026-01-15", excluded: true } }]);
    const report = Report_build(store.get()!, "2026-01-12", "2026-01-18", new Set(["2026-01-14"]));
    expect(report.averages.calories).to.equal(200);
    expect(report.averages.protein).to.equal(undefined);
    expect(report.loggedDays).to.equal(3);
    expect(report.countedDays).to.equal(2);
    expect(report.trainingAverages.calories).to.equal(300);
    expect(Diary_day(store.get()!.logs, "2026-01-13")).to.eql([]);
  });

  it("suggests food only when a protein target is set, inside the calories left", async () => {
    const { data } = await seededStore();
    expect(Suggestion_list(data, {}, {})).to.eql([]);
    const rows = Suggestion_list(
      data,
      { protein: 10, calories: 100 },
      { protein: { min: 50 }, calories: { max: 500 } }
    );
    expect(rows.length).to.equal(3);
    expect(rows.every((row) => row.total.nutrients.calories! <= 400)).to.equal(true);
    expect(food("x", {}).name).to.equal("x");
  });
});
