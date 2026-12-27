import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("health and life trackers", async ({ page }) => {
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
  await fill("Password", randomUUID());
  await fill("Vault passphrase", pass);
  await click("Create account");
  await click("I saved my key");
  await click("Body");
  await page.getByText("Sleep", { exact: true }).click();
  await click("Save database");
  await click("New record");
  await fill("Record title", "Night");
  await page.getByLabel(/Bedtime/).fill("2026-03-03T22:30");
  await page.getByLabel(/Wake time/).fill("2026-03-04T06:30");
  await click("Save record");
  await click("Body");
  await fill("Log date", "2026-03-04");
  await expect(page.getByText("480", { exact: true })).toBeVisible();
  await click("Career");
  await page.getByText("Job applications", { exact: true }).click();
  await click("Save database");
  await expect(page.getByRole("combobox", { name: "Layout" })).toHaveValue(
    "Kanban",
  );
  await click("Deen");
  await page.getByText("Duas", { exact: true }).click();
  await click("Save database");
  await click("New record");
  await fill("Record title", "Personal");
  await page.getByLabel("Arabic", { exact: true }).fill("مَرْحَبًا");
  await click("Save record");
  await expect(page.getByText("مَرْحَبًا")).toBeVisible();
  expect(errors).toEqual([]);
});
