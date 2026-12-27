import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("vault rewrap, restore to a fresh profile and accessible navigation", async ({
  page,
  browser,
}) => {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const fill = (name: string, value: string) =>
    page.getByLabel(name, { exact: true }).fill(value);
  const pass = randomUUID();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await click("Create account");
  await fill("Email address", randomUUID() + "@example.org");
  const password = randomUUID();
  await fill("Password", password);
  await fill("Vault passphrase", pass);
  await click("Create account");
  await click("I saved my key");
  const audit = async () => {
    const result = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    return result.violations.map((v) => [
      v.id,
      v.nodes.slice(0, 3).map((n) => n.target),
    ]);
  };
  await expect(page.getByText("No open tasks.")).toBeVisible();
  const issues = await audit();
  await click("New note");
  await fill("Title", "Backup probe");
  await fill("Note body", "This stays sealed");
  await click("Save note");
  await expect(page.getByText("Backup probe", { exact: true })).toBeVisible();
  await expect(page.locator(".status")).toHaveText("Synced");
  await click("Settings");
  issues.push(...(await audit()));
  const download = page.waitForEvent("download");
  await click("Download backup");
  const path = await (await download).path();
  await page.getByText("Sessions and account security").click();
  await click("List devices");
  await expect(page.getByText(/This session/)).toBeVisible();
  const next = randomUUID();
  await fill("Existing vault passphrase", pass);
  await fill("New vault passphrase", next);
  await fill("Confirm vault passphrase", next);
  await fill("Confirm account password", password);
  page.once("dialog", (d) => d.accept());
  await click("Apply security change");
  await fill("Vault passphrase", next);
  await click("Unlock vault");
  await click("Private notes");
  await expect(page.getByText("Backup probe", { exact: true })).toBeVisible();
  const b = await browser.newPage();
  await b.goto("/");
  const press = (name: string) =>
    b.getByRole("button", { name, exact: true }).click();
  await press("Create account");
  for (const [name, value] of [
    ["Email address", randomUUID() + "@example.org"],
    ["Password", randomUUID()],
    ["Vault passphrase", randomUUID()],
  ])
    await b.getByLabel(name, { exact: true }).fill(value);
  await press("Create account");
  await press("I saved my key");
  await press("Settings");
  await b.getByLabel("Restore from a backup").setInputFiles(path);
  await b.getByLabel("Backup passphrase", { exact: true }).fill(pass);
  b.once("dialog", (d) => d.accept());
  await press("Preview restore");
  await expect(b.getByText(/Restored 1 items/)).toBeVisible();
  await press("Private notes");
  await b.getByText("Backup probe", { exact: true }).click();
  await expect(b.getByLabel("Note body")).toHaveValue("This stays sealed");
  await b.close();
  expect(errors).toEqual([]);
  expect(issues).toEqual([]);
});
