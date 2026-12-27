import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("assistant preview, encrypted activity and undo", async ({ page }) => {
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
  await click("Assistant");
  await fill(
    "Message",
    "Task: Organise shelf tomorrow\nNote: Storage bins\nI completed 30 push-ups.",
  );
  await click("Preview or search");
  await expect(page.getByText("Review changes")).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await click("Apply changes");
  await expect(page.getByText(/Saved locally · 4 records/)).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await click("Undo assistant changes");
  await expect(page.getByText(/Undone · 4 records/)).toBeVisible();
  await page.context().setOffline(true);
  await page.reload();
  await fill("Vault passphrase", pass);
  await click("Unlock vault");
  await expect(
    page.getByRole("button", { name: "Assistant", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Control+Shift+A");
  await expect(page.getByText("Undo previous changes").last()).toBeAttached();
  await fill("Message", "Note: My new note\nTask: Review tomorrow");
  await click("Preview or search");
  page.once("dialog", (d) => d.accept());
  await click("Apply changes");
  await expect(page.getByText(/Saved locally · 2 records/)).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.locator(".status")).toHaveText("Synced");
  await click("Tasks");
  await expect(page.getByText("Review", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
