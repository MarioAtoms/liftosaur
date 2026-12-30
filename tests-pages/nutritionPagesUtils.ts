import { expect, Page } from "@playwright/test";

export const APP = "/liftosaur/app/";
export const SMOOTHIE = `${APP}?nutrition=log&meal=usual-orgain-smoothie`;

export async function startWithProgram(page: Page): Promise<void> {
  await page.goto(`${APP}?skipintro=1&nosync=true`);
  await page.getByTestId("program-select-builtin").click();
  await page
    .getByRole("button", { name: /Basic Beginner/ })
    .first()
    .click();
  await page.getByTestId("clone-program").click();
  await expect(page.getByTestId("footer-nutrition")).toBeVisible();
}

export async function waitForOfflineCopy(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    if (registration.active?.state !== "activated") {
      await new Promise<void>((resolve) => {
        registration.active?.addEventListener("statechange", () => resolve());
      });
    }
  });
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const names = await caches.keys();
        const requests = (await Promise.all(names.map(async (name) => (await caches.open(name)).keys()))).flat();
        return requests.filter((request) => request.url.includes("/chunks/")).length;
      })
    )
    .toBeGreaterThan(2);
}

export async function savedLogs(page: Page): Promise<{ id: string; name: string; refId?: string }[]> {
  return page.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open("strength-honor-nutrition");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const all = request.result.transaction("logs").objectStore("logs").getAll();
          all.onsuccess = () => {
            request.result.close();
            resolve(all.result);
          };
        };
      })
  );
}

export async function skipSetup(page: Page): Promise<void> {
  await page.getByTestId("setup-skip").click();
}

export async function picture(page: Page, name: string): Promise<void> {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `test-results/screenshots/${name}.png` });
}
