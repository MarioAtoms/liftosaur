import { readFileSync } from "fs";
import { expect, Page, test } from "@playwright/test";
import { APP, picture, savedLogs, SMOOTHIE } from "./nutritionPagesUtils";

async function startWithProgram(page: Page): Promise<void> {
  await page.goto(`${APP}?skipintro=1&nosync=true`);
  await page.getByTestId("program-select-builtin").click();
  await page
    .getByRole("button", { name: /Basic Beginner/ })
    .first()
    .click();
  await page.getByTestId("clone-program").click();
  await expect(page.getByTestId("footer-nutrition")).toBeVisible();
}

async function openFile(page: Page, name: string, json: object): Promise<void> {
  const chooser = page.waitForEvent("filechooser");
  await page.getByText(name, { exact: true }).click();
  const buffer = Buffer.from(JSON.stringify(json));
  await (await chooser).setFiles({ name: "backup.json", mimeType: "application/json", buffer });
}

test("the full app backup carries nutrition, and an old backup leaves it alone", async ({ page }) => {
  const messages: string[] = [];
  page.on("dialog", (dialog) => {
    messages.push(dialog.message());
    return dialog.accept();
  });
  await startWithProgram(page);
  await expect(page.getByTestId("nutrition-home-card")).toBeVisible();
  await picture(page, "home");
  await page.getByTestId("footer-nutrition").click();
  await page.getByTestId("setup-skip").click();
  await page.getByTestId("usual-usual-orgain-smoothie").click();
  await expect(page.getByTestId("protein-value")).toHaveText("42g");
  await page.getByTestId("nutrition-close").click();
  await expect(page.getByTestId("nutrition-home-card")).toContainText("42 g protein today");

  await page.getByTestId("footer-me").click();
  const download = page.waitForEvent("download");
  await page.getByText("Export data to JSON file", { exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^liftosaur-[\d-]{8,10}\.json$/);
  const backup = JSON.parse(readFileSync(await file.path(), "utf8"));
  expect(Object.keys(backup.nutrition.data.logs)).toHaveLength(1);
  expect(backup.programs.length).toBeGreaterThan(0);

  const { nutrition, ...old } = backup;
  await openFile(page, "Import data from JSON file", old);
  await expect.poll(() => messages.join("\n")).toContain("Successfully imported");
  expect(messages.join("\n")).not.toContain("nutrition data");
  expect(await savedLogs(page)).toHaveLength(1);

  const [log] = Object.values(nutrition.data.logs) as { id: string }[];
  nutrition.data.logs.restored = { ...log, id: "restored" };
  await openFile(page, "Import data from JSON file", { ...old, nutrition });
  await expect.poll(() => messages.join("\n")).toContain("Nutrition is restored too");
  expect(await savedLogs(page)).toHaveLength(2);
});

test("workouts stay as they were after nutrition is used", async ({ page }) => {
  await startWithProgram(page);
  const read = (): Promise<string> =>
    page.evaluate(
      () =>
        new Promise<string>((resolve, reject) => {
          const request = indexedDB.open("keyval-store");
          request.onerror = () => reject(request.error);
          request.onsuccess = () => {
            const database = request.result;
            const [store] = Array.from(database.objectStoreNames);
            const table = database.transaction(store).objectStore(store);
            const keys = table.getAllKeys();
            const values = table.getAll();
            values.onsuccess = () => {
              database.close();
              const rows = keys.result.map((key, index) => [String(key), values.result[index]]);
              resolve(JSON.stringify(rows.filter(([key]) => /(programs|history)/.test(key))));
            };
          };
        })
    );
  await page.waitForTimeout(1000);
  const before = await read();
  expect(before).toContain("Basic Beginner");
  await page.goto(SMOOTHIE);
  await expect(page.getByTestId("quick-title")).toHaveText("Logged");
  expect(await read()).toBe(before);
  await page.getByTestId("nutrition-close").click();
  await expect(page.getByTestId("footer-nutrition")).toBeVisible();
});
