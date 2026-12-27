import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("custom databases, linked records, saved views and offline navigation", async ({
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
  const choose = (name: string, option: string) =>
    page
      .getByRole("combobox", { name, exact: true })
      .selectOption({ label: option });
  await click("Databases");
  await click("Inventory template");
  await fill("Database name", "Stores");
  await page.getByLabel("Pin to sidebar").check();
  await click("Add field");
  await page.getByLabel("Field name").last().fill("Supplier");
  await page.getByLabel("Field type").last().selectOption("Relationship");
  await click("Save database");
  await click("New record");
  await fill("Record title", "Paperworks");
  await click("Save record");
  await click("New record");
  await fill("Record title", "Small envelopes");
  await fill("Price · INR", "0.1");
  await fill("Quantity", "3");
  await fill("Category", "Mail");
  await choose("Supplier", "Stores · Paperworks");
  await click("Save record");
  await expect(
    page.getByRole("cell", { name: "0.3", exact: true }),
  ).toBeVisible();
  await choose("Layout", "Chart");
  await choose("Group by", "Category");
  await page.getByText("View settings").click();
  await choose("Measure", "Value");
  await choose("Calculation", "Sum");
  await fill("View name", "Value by category");
  await click("Save as new view");
  await expect(page.getByRole("progressbar", { name: "Mail" })).toHaveAttribute(
    "value",
    "0.3",
  );
  await click("Settings");
  await page.getByText("Navigation and modules").click();
  await fill("Rename Databases", "My collections");
  await choose("Landing page", "My collections");
  await choose("Mobile 1", "My collections");
  await click("Save navigation");
  await expect(page.getByText("Navigation saved on this device")).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "My collections",
  );
  await page.context().setOffline(true);
  await page.reload();
  await fill("Vault passphrase", pass);
  await click("Unlock vault");
  await expect(
    page.getByRole("button", { name: "New database" }),
  ).toBeVisible();
  await click("Stores");
  await click("Value by category");
  await expect(page.getByRole("progressbar", { name: "Mail" })).toBeVisible();
  await click("All records");
  await click("Paperworks");
  await click("Small envelopes");
  await fill("Quantity", "7");
  await click("Save record");
  await expect(
    page.getByRole("cell", { name: "0.7", exact: true }),
  ).toBeVisible();
  await page.setViewportSize({ width: 360, height: 740 });
  await click("My collections");
  await click("Tracker template");
  await click("Add field");
  await page.getByLabel("Field name").last().fill("Invoice");
  await page.getByLabel("Field type").last().selectOption("Attachment");
  await click("Save database");
  await click("New record");
  await fill("Record title", "Checklist");
  await page.getByLabel("Save as record template").check();
  await fill("Notes", "Check quantity");
  await click("Save record");
  await click("Use Checklist");
  await expect(page.getByLabel("Notes")).toHaveValue("Check quantity");
  await fill("Record title", "Reorder");
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "invoice.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("receipt"),
    });
  await expect(
    page.getByRole("button", { name: "Remove invoice.txt" }),
  ).toBeVisible();
  await fill("Due", "2026-12-26");
  await choose("Stage", "Active");
  await click("Save record");
  await choose("Layout", "Kanban");
  await choose("Move Reorder", "Done");
  await expect(
    page.getByRole("combobox", { name: "Move Reorder" }),
  ).toHaveValue("Done");
  for (const layout of ["List", "Gallery", "Calendar", "Timeline"]) {
    await choose("Layout", layout);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
  }
  await expect(page.getByRole("button", { name: "Reorder" })).toBeVisible();
  await click("Reorder");
  await page.getByText("Download attachment").click();
  await fill("Vault passphrase", pass);
  const file = page.waitForEvent("download");
  await click("Download plaintext");
  expect((await file).suggestedFilename()).toBe("invoice.txt");
  await click("Save record");
  await page.context().setOffline(false);
  await expect(page.getByText("Synced", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
