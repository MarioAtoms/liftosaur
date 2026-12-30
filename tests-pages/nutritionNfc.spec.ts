import { expect, Page, test } from "@playwright/test";
import { APP, picture, savedLogs } from "./nutritionPagesUtils";

async function fakeNfc(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const host = window as unknown as Record<string, unknown>;
    host.nfcTag = undefined;
    host.nfcReaders = [];
    host.NDEFReader = class extends EventTarget {
      public async write(message: { records: { data: string }[] }): Promise<void> {
        host.nfcTag = message.records[0].data;
      }
      public async scan(): Promise<void> {
        (host.nfcReaders as unknown[]).push(this);
        if (host.nfcTag != null) {
          setTimeout(() => (host.tapNfc as (reader: unknown) => void)(this), 50);
        }
      }
    };
    host.tapNfc = (reader: EventTarget) => {
      const data = new DataView(new TextEncoder().encode(String(host.nfcTag)).buffer);
      const event = Object.assign(new Event("reading"), { message: { records: [{ recordType: "url", data }] } });
      reader.dispatchEvent(event);
    };
  });
}

test("writes a tag, reads it back, and a tap on it logs the meal", async ({ page }) => {
  await fakeNfc(page);
  await page.goto(`${APP}?nutrition=nfc`);
  await page.getByTestId("tag-new").click();
  await page.getByTestId("tag-name").fill("Morning smoothie");
  await page.getByTestId("tag-location").fill("Shaker");
  await page.getByTestId("tag-target").selectOption("usual-orgain-smoothie");
  await page.getByTestId("tag-write").click();
  await expect(page.getByTestId("tag-written")).toContainText("read back correctly");
  const url = await page.evaluate(() => String((window as unknown as { nfcTag: string }).nfcTag));
  expect(new URL(url).pathname).toBe(APP);
  expect(url.length).toBeLessThan(120);
  await picture(page, "nfc-tag");
  await page.getByTestId("sheet-close").click();
  await picture(page, "nfc-manager");
  expect(await savedLogs(page)).toHaveLength(0);

  await page.goto(url);
  await expect(page.getByTestId("quick-title")).toHaveText("Logged");
  expect(await savedLogs(page)).toHaveLength(1);
});

test("a switched-off tag logs nothing and says why", async ({ page }) => {
  await fakeNfc(page);
  await page.goto(`${APP}?nutrition=nfc`);
  await page.getByTestId("tag-new").click();
  await page.getByTestId("tag-name").fill("Fridge");
  await page.getByTestId("tag-target").selectOption("usual-orgain-smoothie");
  const url = await page.getByTestId("tag-url").textContent();
  await page.getByTestId("tag-enabled").uncheck();
  await page.getByTestId("tag-save").click();
  await page.goto(url!.trim());
  await expect(page.getByTestId("quick-message")).toContainText("switched off");
  expect(await savedLogs(page)).toHaveLength(0);
});

test("without NFC the tag screen explains what to do and still gives a link", async ({ page }) => {
  await page.addInitScript(() => {
    delete (window as unknown as { NDEFReader?: unknown }).NDEFReader;
  });
  await page.goto(`${APP}?nutrition=nfc`);
  await expect(page.getByTestId("nfc-unsupported")).toContainText("Chrome on an Android phone");
  await page.getByTestId("tag-new").click();
  await expect(page.getByTestId("tag-url")).toContainText("nutrition=tag");
});
