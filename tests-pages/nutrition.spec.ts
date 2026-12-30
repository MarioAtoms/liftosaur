import { expect, test } from "@playwright/test";
import {
  APP,
  picture,
  savedLogs,
  skipSetup,
  SMOOTHIE,
  startWithProgram,
  waitForOfflineCopy,
} from "./nutritionPagesUtils";

test("a link logs a meal once, and a reload doesn't log it again", async ({ page }) => {
  await page.goto(SMOOTHIE);
  await expect(page.getByTestId("quick-title")).toHaveText("Logged");
  await expect(page.getByTestId("quick-protein")).toContainText("+42 g protein");
  await picture(page, "quick-log");
  await expect(page).toHaveURL(new RegExp(`${APP}$`));
  expect(await savedLogs(page)).toHaveLength(1);
  await page.reload();
  await page.waitForTimeout(1500);
  expect(await savedLogs(page)).toHaveLength(1);
});

test("the same link twice in a row says so, and Undo takes the meal out", async ({ page }) => {
  await page.goto(SMOOTHIE);
  await expect(page.getByTestId("quick-title")).toHaveText("Logged");
  await page.goto(SMOOTHIE);
  await expect(page.getByTestId("quick-title")).toHaveText("Already logged just now");
  expect(await savedLogs(page)).toHaveLength(1);
  await page.getByTestId("quick-undo").click();
  await expect(page.getByTestId("protein-value")).toHaveText("0g");
  expect(await savedLogs(page)).toHaveLength(0);
});

test("a confirmation left behind doesn't come back later with its Undo", async ({ page }) => {
  await startWithProgram(page);
  await page.goto(SMOOTHIE);
  await expect(page.getByTestId("quick-title")).toHaveText("Logged");
  await page.getByTestId("nutrition-close").click();
  await page.getByTestId("footer-nutrition").click();
  await skipSetup(page);
  await expect(page.getByTestId("protein-value")).toHaveText("42g");
  await expect(page.getByTestId("quick-title")).toHaveCount(0);
  expect(await savedLogs(page)).toHaveLength(1);
});

test("two windows opening the same link log it once", async ({ context }) => {
  const [first, second] = await Promise.all([context.newPage(), context.newPage()]);
  await Promise.all([first.goto(SMOOTHIE), second.goto(SMOOTHIE)]);
  await expect(first.getByTestId("quick-title")).toBeVisible();
  await expect(second.getByTestId("quick-title")).toBeVisible();
  expect(await savedLogs(first)).toHaveLength(1);
});

test("links work offline after one visit", async ({ page, context }) => {
  await page.goto(`${APP}?nutrition=today`);
  await expect(page.getByTestId("today-summary")).toBeVisible();
  await waitForOfflineCopy(page);
  await context.setOffline(true);
  await page.goto(SMOOTHIE);
  await expect(page.getByTestId("quick-title")).toHaveText("Logged");
  await page.goto(`${APP}?nutrition=repeat-last`);
  await expect(page.getByTestId("quick-title")).toHaveText("Logged");
  expect(await savedLogs(page)).toHaveLength(2);
  await page.goto(`${APP}nutrition/log?meal=usual-orgain-smoothie`);
  await expect(page.getByTestId("quick-title")).toHaveText("Already logged just now");
  await page.getByTestId("tab-recipes").click();
  await expect(page.getByTestId("recipe-count")).toHaveText("44 recipes");
});

test("every documented link form opens on a cold start", async ({ browser }) => {
  const forms = [
    [`${APP}#/nutrition/log?meal=usual-orgain-smoothie`, "quick-confirmation"],
    [`${APP}nutrition/log?meal=usual-orgain-smoothie`, "quick-confirmation"],
    [`${APP}nutrition/grocery`, "grocery-screen"],
    [`${APP}nutrition/nfc`, "nfc-screen"],
    [`${APP}nutrition`, "today-summary"],
    [`${APP}nutrition/recipes/rkp-01-huevos-rancheros-with-black-beans`, "recipe-detail"],
  ];
  for (const [url, testId] of forms) {
    const context = await browser.newContext({ baseURL: "http://localhost:4173" });
    const page = await context.newPage();
    await page.goto(url);
    await expect(page.getByTestId(testId), url).toBeVisible();
    await context.close();
  }
});

test("a broken link logs nothing and says why", async ({ page }) => {
  await page.goto(`${APP}?nutrition=log&meal=not-a-meal`);
  await expect(page.getByTestId("quick-message")).toContainText("Nothing was logged");
  expect(await savedLogs(page)).toHaveLength(0);
});

test("setup, logging, a swap and trends", async ({ page }) => {
  await page.goto(`${APP}?nutrition=today`);
  await page.getByTestId("setup-prompt").getByText("Set your own targets").click();
  await page.getByTestId("target-protein-min").fill("100");
  await page.getByTestId("target-calories-min").fill("1000");
  await page.getByTestId("target-calories-max").fill("2000");
  await page.getByTestId("target-fiber-min").fill("10");
  await picture(page, "setup");
  await page.getByTestId("setup-save").click();
  await page.getByTestId("usual-usual-orgain-smoothie").click();
  await expect(page.getByTestId("protein-value")).toHaveText("42g");
  await expect(page.getByTestId("protein-remaining")).toHaveText("58 g to go");
  await page.getByTestId("usual-usual-white-rice").click();
  await page.getByTestId("portion-amount").fill("200");
  await page.getByTestId("portion-submit").click();
  await expect(page.getByTestId("log-entry")).toHaveCount(2);
  await page.getByTestId("notice-close").click();
  await picture(page, "today");

  await page.getByTestId("tab-recipes").click();
  await page.getByTestId("recipe-search").fill("chicken");
  await picture(page, "recipes");
  await page.locator("[data-testid^=recipe-rkp]").first().click();
  await page
    .getByRole("button", { name: /^Swap .*chicken/i })
    .first()
    .click();
  await expect(page.getByTestId("swap-sheet")).toBeVisible();
  await page.locator("[data-testid^=swap-idea-]").first().click();
  await picture(page, "recipe-swap");
  await page.getByTestId("swap-submit").click();
  await expect(page.getByTestId("log-once")).toBeVisible();
  await page.getByTestId("save-version").click();
  await page.getByTestId("version-name").fill("Test version");
  await page.getByTestId("version-save").click();
  await expect(page.getByText("Test version (default)")).toBeVisible();
  await picture(page, "recipe-detail");

  await page.getByTestId("tab-reports").click();
  await expect(page.getByTestId("report-overview")).toContainText("1 of 7");
  await picture(page, "trends");
});

test("the grocery list combines recipes and keeps checked items", async ({ page }) => {
  await page.goto(`${APP}?nutrition=grocery`);
  await page.getByTestId("grocery-build").click();
  await page.locator("[data-testid^=pick-recipe-]").nth(0).click();
  await page.locator("[data-testid^=pick-recipe-]").nth(3).click();
  await page.getByTestId("build-submit").click();
  const first = page.locator("[data-testid^=grocery-item-]").first();
  await first.check();
  await page.getByTestId("notice-close").click();
  await picture(page, "grocery");
  const left = await page.getByTestId("grocery-left").textContent();
  await page.goto(`${APP}?nutrition=grocery`);
  await expect(page.getByTestId("grocery-left")).toHaveText(left!);
});

test("Back closes a sheet first, then goes back a screen", async ({ page }) => {
  await page.goto(`${APP}?nutrition=recipes`);
  await page.locator("[data-testid^=recipe-rkp]").first().waitFor();
  await page.getByTestId("open-filters").click();
  await expect(page.getByTestId("filter-sheet")).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId("filter-sheet")).toBeHidden();
  await expect(page.getByTestId("recipe-count")).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId("today-summary")).toBeVisible();
});

test("dark theme and first-run setup from the bottom bar", async ({ page }) => {
  await page.goto(`${APP}?nutrition=today`);
  await page.getByTestId("tab-more").click();
  await page.getByTestId("more-preferences").click();
  await page.getByTestId("pref-theme").selectOption("dark");
  await page.getByTestId("tab-today").click();
  await page.getByTestId("usual-usual-orgain-smoothie").click();
  await expect(page.getByTestId("protein-value")).toHaveText("42g");
  await page.getByTestId("notice-close").click();
  await picture(page, "today-dark");
  await page.getByTestId("setup-prompt").getByText("Set your own targets").click();
  await skipSetup(page);
  await expect(page.getByTestId("today-summary")).toBeVisible();
});

test("every screen fits a phone, with targets big enough to tap", async ({ page }) => {
  const routes = ["today", "recipes", "recipe&id=rkp-20-chicken-and-broccoli-stir-fry", "grocery", "plan"];
  routes.push("reports", "usuals", "nfc");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 700 });
    for (const route of routes) {
      await page.goto(`${APP}?nutrition=${route}`);
      await expect(page.getByTestId("tab-today"), route).toBeVisible();
      await expect(page.locator("main button").first(), route).toBeVisible();
      const faults = await page.evaluate(() => {
        const main = document.querySelector("main")!;
        const wide = main.scrollWidth > main.clientWidth + 1 ? [`scrolls sideways: ${main.scrollWidth}`] : [];
        const small = Array.from(main.querySelectorAll<HTMLElement>("button, a, select, input:not([type=checkbox])"))
          .filter((element) => element.offsetParent != null)
          .map((element) => ({ element, box: element.getBoundingClientRect() }))
          .filter(({ box }) => Math.round(box.height) < 40 || box.width < 24)
          .map(({ element, box }) => `${element.dataset.testid ?? element.textContent}: ${box.width}x${box.height}`);
        return [...wide, ...small];
      });
      expect(faults, `${route} at ${width}`).toEqual([]);
    }
  }
});

test("a double tap logs once, and a deleted recipe can be put back", async ({ page }) => {
  await page.goto(`${APP}?nutrition=today`);
  await page.getByTestId("usual-usual-orgain-smoothie").dblclick();
  await expect(page.getByTestId("log-entry")).toHaveCount(1);
  await page.waitForTimeout(300);
  expect(await savedLogs(page)).toHaveLength(1);
  await page.getByTestId("tab-recipes").click();
  await page.locator("[data-testid^=recipe-rkp]").first().click();
  await page.getByTestId("recipe-delete").click();
  await expect(page.getByTestId("recipe-count")).toHaveText("43 recipes");
  await page.getByTestId("tab-more").click();
  await page.getByTestId("more-deleted").click();
  await page.locator("[data-testid^=restore-rkp]").click();
  await page.getByTestId("tab-recipes").click();
  await expect(page.getByTestId("recipe-count")).toHaveText("44 recipes");
});

test("a link in the address bar works while the app is open", async ({ page }) => {
  await page.goto(`${APP}?nutrition=recipes`);
  await expect(page.getByTestId("recipe-count")).toBeVisible();
  await page.evaluate(() => {
    window.location.hash = "#/nutrition/log?meal=usual-orgain-smoothie";
  });
  await expect(page.getByTestId("quick-title")).toHaveText("Logged");
  await expect(page).toHaveURL(new RegExp(`${APP}$`));
  expect(await savedLogs(page)).toHaveLength(1);
});
