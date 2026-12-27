import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("wealth accounts, budgets, recurring payments, corrections and offline balances", async ({
  page,
  browser,
}) => {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const fill = (name: string, value: string) =>
    page.getByLabel(name, { exact: true }).fill(value);
  const pass = randomUUID(),
    email = randomUUID() + "@example.org",
    password = randomUUID();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await click("Create account");
  await fill("Email address", email);
  await fill("Password", password);
  await fill("Vault passphrase", pass);
  await click("Create account");
  await click("I saved my key");
  const choose = (name: string, option: string) =>
    page
      .getByRole("combobox", { name, exact: true })
      .selectOption({ label: option });
  page.on("dialog", (d) => d.accept());
  await click("Wealth");
  for (const [name, opening] of [
    ["Current", "1000.10"],
    ["Savings pot", "20.20"],
  ]) {
    await click("New account");
    await fill("Name", name);
    await fill("Opening balance", opening);
    await click("Save account");
  }
  await click("Transactions");
  async function post(flow: string, name: string, amount: string) {
    await click("New transaction");
    await fill("Name", name);
    await choose("Transaction type", flow);
    await choose("Account", "Current");
    await fill("Amount", amount);
    if (flow === "Transfer") await choose("Destination account", "Savings pot");
    if (flow === "Expense") await fill("Category", "Food");
    await click("Save transaction");
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  await post("Transfer", "Move cash", "30.05");
  await post("Income", "Salary", "100");
  await post("Expense", "Lunch", "80.11");
  await click("Budgets");
  await click("New budget");
  await fill("Name", "Meals");
  await fill("Limit", "100");
  await fill("Category", "Food");
  await click("Save budget");
  await expect(page.getByText("INR 19.89 remaining")).toBeVisible();
  await expect(page.getByText("At least 80% used")).toBeVisible();
  await click("Plans");
  await click("New plan");
  await fill("Name", "Library fee");
  await choose("Plan type", "Subscription");
  await choose("Repeat", "Monthly");
  await fill("Amount", "5.20");
  await click("Save plan");
  await expect(page.locator(".status")).toHaveText("Synced");
  const second = await browser.newPage();
  second.on("dialog", (d) => d.accept());
  const press = (name: string) =>
    second.getByRole("button", { name, exact: true }).click();
  await second.goto("/");
  await second.getByLabel("Email address").fill(email);
  await second.getByLabel("Password", { exact: true }).fill(password);
  await press("Sign in");
  await second.getByLabel("Vault passphrase", { exact: true }).fill(pass);
  await press("Unlock vault");
  await press("Wealth");
  await press("Plans");
  await expect(
    second.getByRole("button", { name: "Library fee" }),
  ).toBeVisible();
  await second.context().setOffline(true);
  await press("Review payment");
  await second
    .getByRole("combobox", { name: "Account", exact: true })
    .selectOption({ label: "Current" });
  await press("Save transaction");
  await expect(
    second.getByRole("button", { name: "Library fee" }),
  ).toBeVisible();
  await click("Review payment");
  await choose("Account", "Current");
  await click("Save transaction");
  await click("Overview");
  await expect(page.getByText("INR 1034.99")).toBeVisible();
  await expect(page.getByText("INR 50.25")).toBeVisible();
  await expect(page.locator(".status")).toHaveText("Synced");
  await second.context().setOffline(false);
  await second.getByText(/Conflict detected/).click();
  await second.getByText("Conflict · Review versions").click();
  await expect(second.getByRole("button", { name: "Keep both" })).toHaveCount(
    0,
  );
  await press("Keep server version");
  await expect(second.getByText("INR 1034.99")).toBeVisible();
  await second.close();
  await page.context().setOffline(true);
  await click("Transactions");
  await click("Lunch");
  await fill("Amount", "90.11");
  await click("Save correction");
  await click("Lunch");
  await expect(page.getByText("Correction history (1)")).toBeVisible();
  await click("Cancel");
  await page.reload();
  await fill("Vault passphrase", pass);
  await click("Unlock vault");
  await click("Wealth");
  await expect(page.getByText("INR 1024.99")).toBeVisible();
  await click("Reports");
  await expect(page.getByText("INR 4.69")).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.locator(".status")).toHaveText("Synced");
  await click("CSV");
  const header =
    "date,type,account,destination,amount,currency,category,title,description,splits,reference";
  const file = async (amount: string) =>
    page.getByLabel("CSV file").setInputFiles({
      name: "transactions.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        header +
          "\n2025-01-01,Income,Current,," +
          amount +
          ",INR,Work,Consulting,,,ref1",
      ),
    });
  await file("1.333");
  await expect(page.getByText(/Row 2/)).toBeVisible();
  await file("1.33");
  await click("Confirm import");
  await expect(page.getByText("Saved locally · 1")).toBeVisible();
  await file("1.33");
  await expect(page.getByText(/Duplicate reference/)).toBeVisible();
  await fill("Vault passphrase", pass);
  const download = page.waitForEvent("download");
  await click("Download plaintext CSV");
  expect((await download).suggestedFilename()).toBe("transactions-INR.csv");
  await page.setViewportSize({ width: 360, height: 740 });
  await click("Reports");
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  expect(errors).toEqual([]);
});
