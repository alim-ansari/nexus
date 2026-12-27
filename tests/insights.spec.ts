import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("confirmed automation, execution history and insights", async ({
  page,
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
  await fill("Password", randomUUID());
  await fill("Vault passphrase", pass);
  await click("Create account");
  await click("I saved my key");
  await click("Automations");
  await fill("Rule name", "When finished");
  await fill("Action text", "Write recap");
  await click("Save paused rule");
  page.once("dialog", (d) => d.accept());
  await click("Enable");
  await expect(
    page.getByRole("button", { name: "Disable", exact: true }),
  ).toBeVisible();
  await click("Tasks");
  await click("New task");
  await fill("Title", "Initial job");
  await click("Save task");
  await click("Complete Initial job");
  await expect(page.getByText("Write recap", { exact: true })).toBeVisible();
  await click("Insights");
  await expect(
    page.getByRole("button", { name: /Initial job task/ }),
  ).toBeVisible();
  await click("Automations");
  await expect(
    page.getByText(/When finished · Create task · Write recap · Initial job/),
  ).toHaveCount(1);
  await click("Disable");
  await expect(
    page.getByRole("button", { name: "Enable", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
