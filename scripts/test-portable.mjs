import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
const url = process.argv[2];
if (!url) throw Error("Pass the URL of the hosted offline web build.");
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
});
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.goto(url);
  await page.waitForFunction(
    async () =>
      (await navigator.serviceWorker.getRegistration())?.active?.state ===
      "activated",
  );
  await page.getByText(/Ready offline/).waitFor();
  await context.setOffline(true);
  await page.reload();
  await click("Create workspace");
  await page.locator("input[name=name]").fill("Skyline");
  const password = crypto.randomUUID();
  for (const name of ["pass", "again"])
    await page.locator("input[name=" + name + "]").fill(password);
  await click("Create workspace");
  await click("I saved my key");
  await page.getByRole("button", { name: "New task", exact: true }).waitFor();
  await page.reload();
  await page.locator("input[name=pass]").fill(password);
  await click("Unlock vault");
  await click("Open menu");
  await click("Settings");
  await click("Back up here");
  await click("Browse device backups");
  await page.locator("select[name=copy]").waitFor();
  assert.ok((await page.locator("select[name=copy] option").count()) >= 2);
  const download = page.waitForEvent("download");
  await click("Export backup");
  const file = await readFile(await (await download).path(), "utf8");
  assert.equal(JSON.parse(file).format, "nexus-offline-1");
  assert.ok(!file.includes("Skyline"));
  console.log(
    "Offline setup, unlock, local snapshots and encrypted export passed.",
  );
} finally {
  await browser.close();
}
