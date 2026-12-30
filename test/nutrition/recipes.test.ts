import "mocha";
import { expect } from "chai";
import { Amount_convert, Amount_format, Amount_parse, Amount_toGrams } from "../../src/nutrition/amounts";
import { Nutrients_format, Nutrients_sum, Nutrients_total } from "../../src/nutrition/nutrients";
import {
  Ingredient_setAmount,
  Ingredient_swap,
  Recipe_duplicate,
  Recipe_forLogging,
  Recipe_forPortion,
  Recipe_perServing,
  Recipe_saveAsVersion,
  Recipe_scale,
  Recipe_versions,
} from "../../src/nutrition/recipes";
import { EMPTY_RECIPE_FILTER, Search_foods, Search_recipes } from "../../src/nutrition/foodSearch";
import { Food_containsDairy, Recipe_containsDairy } from "../../src/nutrition/foods";
import { Seed_foods, Seed_recipes } from "../../src/nutrition/seed";
import { Swap_dairyIdea, Swap_ideas } from "../../src/nutrition/swaps";
import { food, seededStore } from "./utils/nutritionTestUtils";

const foods = Object.fromEntries(Seed_foods().map((item) => [item.id, item]));
const recipes = Object.fromEntries(Seed_recipes().map((item) => [item.id, item]));

describe("Nutrition amounts", () => {
  it("shows readable fractions", () => {
    expect([0.5, 1.5, 0.333, 2.667, 0.125, 3, 0.1].map((value) => Amount_format(value))).to.eql([
      "½",
      "1½",
      "⅓",
      "2⅔",
      "⅛",
      "3",
      "0.1",
    ]);
    expect(Amount_format(136.4, "g")).to.equal("136");
  });

  it("reads fractions a person types", () => {
    expect(["1/2", "1 1/2", "1½", "¾", "2.5", "0,5", "3."].map(Amount_parse)).to.eql([
      0.5, 1.5, 1.5, 0.75, 2.5, 0.5, 3,
    ]);
    expect(["", "abc", "1/0", "-3", "1e5"].map(Amount_parse)).to.eql(Array(5).fill(undefined));
  });

  it("converts compatible units and refuses unknown densities", () => {
    expect(Amount_convert(1, "cup", "tbsp")).to.be.closeTo(16, 0.01);
    expect(Amount_convert(1, "lb", "g")).to.be.closeTo(453.6, 0.1);
    expect(Amount_convert(1, "cup", "g")).to.equal(undefined);
    expect(Amount_toGrams(1, "cup", foods.ricecooked)).to.be.closeTo(158, 1);
    expect(Amount_toGrams(2, "item", foods.banana)).to.equal(236);
  });
});

describe("Nutrition totals", () => {
  it("keeps unknown nutrients unknown instead of zero", () => {
    const total = Nutrients_sum([Nutrients_total({ calories: 100, protein: 5 }), Nutrients_total({ calories: 50 })]);
    expect(total.nutrients).to.eql({ calories: 150, protein: 5 });
    expect(total.unknown).to.eql(["protein", "carbs", "fat", "fiber", "satFat"]);
    expect(Nutrients_format(total, "protein")).to.equal("5+");
    expect(Nutrients_format(total, "fiber")).to.equal("unknown");
    expect(Nutrients_format(total, "calories")).to.equal("150");
  });

  it("matches the book for all 44 recipes", () => {
    expect(Object.keys(recipes)).to.have.length(44);
    for (const recipe of Object.values(recipes)) {
      const { nutrients } = Recipe_perServing(recipe, foods);
      expect(nutrients.protein, recipe.id).to.be.closeTo(recipe.bookPerServing!.protein!, 1);
      expect(nutrients.calories, recipe.id).to.be.closeTo(recipe.bookPerServing!.calories!, 6);
    }
  });

  it("marks saturated fat as unknown where the source has no value", () => {
    const bites = Recipe_perServing(recipes["rkp-40-chocolate-peanut-butter-oat-bites"], foods);
    expect(bites.unknown).to.eql(["satFat"]);
  });
});

describe("Nutrition recipe scaling and swaps", () => {
  const recipe = recipes["rkp-01-huevos-rancheros-with-black-beans"];

  it("scales amounts, ranges and text without changing a serving", () => {
    const scaled = Recipe_scale(recipe, 3);
    expect(scaled.ingredients[0].text).to.equal("1 tbsp olive oil".replace("1 tbsp", "3 tsp"));
    expect(scaled.ingredients[1].text).to.equal("¾ small onion, diced");
    expect(Recipe_perServing(scaled, foods).nutrients.protein).to.be.closeTo(
      Recipe_perServing(recipe, foods).nutrients.protein!,
      0.001
    );
    const bowl = Recipe_scale(recipes["rkp-19-five-minute-canned-salmon-rice-bowl"], 2);
    expect(bowl.ingredients.find((item) => item.amountMax != null)?.text).to.equal("2–4 tsp sriracha");
  });

  it("keeps ingredients without an amount as they are", () => {
    const scaled = Recipe_scale(recipes["rkp-03-indian-egg-bhurji-with-spinach"], 5);
    expect(scaled.ingredients.find((item) => item.amount == null)?.amount).to.equal(null);
  });

  it("recalculates when an ingredient is swapped by weight or by a chosen amount", () => {
    const stirFry = recipes["rkp-20-chicken-and-broccoli-stir-fry"];
    const index = stirFry.ingredients.findIndex((item) => item.parts[0]?.foodId === "chicken");
    const grams = stirFry.ingredients[index].parts[0].grams;
    const equal = Ingredient_swap(stirFry.ingredients[index], foods.tofu, { grams });
    expect(equal.parts).to.eql([{ foodId: "tofu", grams }]);
    const swapped = { ...stirFry, ingredients: stirFry.ingredients.map((item, i) => (i === index ? equal : item)) };
    const expected = ((foods.chicken.nutrients.protein! - foods.tofu.nutrients.protein!) * grams) / 100 / 4;
    const before = Recipe_perServing(stirFry, foods).nutrients.protein!;
    expect(before - Recipe_perServing(swapped, foods).nutrients.protein!).to.be.closeTo(expected, 0.001);
    expect(Ingredient_swap(stirFry.ingredients[index], foods.turkey, { grams: 300 }).parts[0].grams).to.equal(300);
  });

  it("changes nutrition with the amount and refuses a unit with no known weight", () => {
    const oil = recipe.ingredients[0];
    expect(Ingredient_setAmount(oil, 4, "tsp", foods).parts[0].grams).to.be.closeTo(18, 0.001);
    expect(Ingredient_setAmount(oil, 1, "tbsp", foods).parts[0].grams).to.be.closeTo(13.5, 0.1);
    expect(Ingredient_setAmount(oil, 1, "item", foods)).to.equal(oil);
  });

  it("offers dairy swaps and simple swaps", () => {
    const yogurt = food("yogurt", { calories: 60 }, { name: "Greek yogurt", dairy: true });
    const ingredient = Ingredient_swap(recipe.ingredients[0], yogurt, { grams: 100 });
    expect(Swap_ideas(ingredient, { ...foods, yogurt })[0]).to.eql({ foodId: "soymilk", reason: "Dairy-free" });
    expect(Swap_dairyIdea("Parmesan")?.instead).to.equal("Nutritional yeast");
    const chicken = recipes["rkp-20-chicken-and-broccoli-stir-fry"].ingredients.find(
      (item) => item.parts[0]?.foodId === "chicken"
    )!;
    expect(Swap_ideas(chicken, foods).map((idea) => idea.foodId)).to.include("turkey");
  });

  it("logs by weight as a share of the batch", () => {
    const batch = recipe.ingredients.reduce((sum, item) => sum + item.parts.reduce((m, part) => m + part.grams, 0), 0);
    const half = Recipe_forPortion(recipe, { grams: batch / 2 }, foods).nutrients.calories!;
    expect(half).to.be.closeTo(Recipe_perServing(recipe, foods).nutrients.calories!, 0.001);
  });

  it("applies a label override only to the values it gives", () => {
    const total = Recipe_perServing({ ...recipe, override: { protein: 50 } }, foods);
    expect(total.nutrients.protein).to.equal(50);
    expect(total.nutrients.calories).to.be.closeTo(624.8, 0.5);
  });

  it("keeps the original when a version is saved, and logs the default version", () => {
    const version = Recipe_saveAsVersion({ ...recipe, servings: 4 }, "v1", "Bigger batch", 1);
    const table = { ...recipes, v1: version, [recipe.id]: { ...recipe, defaultVersionId: "v1" } };
    expect(table[recipe.id].servings).to.equal(2);
    expect(Recipe_versions(version, table).map((item) => item.id)).to.eql([recipe.id, "v1"]);
    expect(Recipe_forLogging(table[recipe.id], table).id).to.equal("v1");
    expect(Recipe_duplicate(version, "copy", 2).versionOf).to.equal(undefined);
  });
});

describe("Nutrition search", () => {
  it("tells dairy from plant foods with the same words", () => {
    const names = ["Cheddar cheese", "Lactose-free milk", "Whey protein", "Butter, salted", "Greek yogurt"];
    expect(names.map((name) => Food_containsDairy(food("x", {}, { name })))).to.eql(Array(5).fill(true));
    const plant = ["Soy milk", "Peanut butter", "Light coconut milk", "Oat milk", "Vegan cheese", "Olive oil"];
    expect(plant.map((name) => Food_containsDairy(food("x", {}, { name })))).to.eql(Array(6).fill(false));
    expect(Object.values(recipes).filter((item) => Recipe_containsDairy(item, foods))).to.eql([]);
  });

  it("finds recipes by name, ingredient, cuisine, tag and notes", async () => {
    const { data } = await seededStore();
    const find = (query: string): string[] =>
      Search_recipes(data, { ...EMPTY_RECIPE_FILTER, query }, "name").map((item) => item.name);
    expect(find("shakshuka")).to.have.length(1);
    expect(find("salmon")).to.have.length(4);
    expect(find("thai")).to.include("Thai Lime Turkey Larb Bowls");
    expect(find("rice-cooker").length).to.equal(6);
    expect(find("pad thai")).to.have.length(1);
    expect(find("zzz")).to.eql([]);
  });

  it("sorts by protein and filters by calories, time and tag", async () => {
    const { data } = await seededStore();
    const sorted = Search_recipes(data, { ...EMPTY_RECIPE_FILTER, maxCalories: 560, tags: ["quick"] }, "protein");
    const protein = sorted.map((item) => Recipe_perServing(item, data.foods).nutrients.protein!);
    expect(protein).to.eql([...protein].sort((a, b) => b - a));
    expect(sorted.length).to.be.greaterThan(1);
  });

  it("puts dairy-free foods first only when the setting asks for it", () => {
    const list = [food("a", {}, { name: "Milk" }), food("b", {}, { name: "Milk, soy" })];
    expect(Search_foods(list, "milk", { dairyFreeFirst: true, limit: 5 })[0].id).to.equal("b");
    expect(Search_foods(list, "milk", { dairyFreeFirst: false, limit: 5 })[0].id).to.equal("a");
  });
});
