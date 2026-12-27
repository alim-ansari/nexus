import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("offline capture, inbox processing, task views, reminders, search and archive", async ({
  page,
  browser,
}) => {
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const fill = async (name: string, value: string) =>
    page.getByLabel(name, { exact: true }).fill(value);
  const pass = randomUUID();
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await click("Create account");
  const email = randomUUID() + "@example.org";
  const password = randomUUID();
  await fill("Email address", email);
  await fill("Password", password);
  await fill("Vault passphrase", pass);
  await click("Create account");
  await click("I saved my key");
  await expect(page.getByText("No open tasks.")).toBeVisible();
  await page.context().grantPermissions(["notifications"]);
  await click("Settings");
  await click("Enable notifications");
  await expect(
    page.getByRole("button", { name: "Disable notifications" }),
  ).toBeVisible();
  await click("Home");
  await page.context().setOffline(true);
  await page.reload();
  await fill("Vault passphrase", pass);
  await click("Unlock vault");
  await click("Quick capture");
  await fill("Capture text", "Read article");
  await click("Save capture");
  await page.getByText("Read article", { exact: true }).click();
  await page.getByLabel("Save as").selectOption("task");
  await fill("Due date", "2020-01-03");
  await fill("Reminder", "2020-01-03T10:15");
  await fill("Tags", "study, focus");
  page.once("dialog", (d) => d.dismiss());
  await click("Home");
  await expect(page.getByLabel("Tags")).toHaveValue("study, focus");
  await page.getByLabel("Priority").selectOption("High");
  await click("Save task");
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const reg = await navigator.serviceWorker.ready;
        return (await reg.getNotifications()).map((n) => n.body);
      }),
    )
    .toContain("You have a pending reminder.");
  await click("Overdue");
  await expect(page.getByText("High priority")).toBeVisible();
  await page.getByText(/1 due ·/).click();
  await click("Snooze for 10 minutes");
  await expect(page.getByText(/1 due ·/)).toHaveCount(0);
  await click("Dismiss reminder");
  await expect(page.getByText("No pending reminders")).toBeVisible();
  await page.keyboard.press("Control+k");
  await page
    .getByRole("textbox", { name: "Search workspace" })
    .fill("#study article");
  await page.getByText("Read article", { exact: true }).click();
  await click("Save task");
  await click("Complete Read article");
  await click("Completed");
  await expect(page.getByText("Read article", { exact: true })).toBeVisible();
  await click("Reopen Read article");
  await click("Open");
  await page.getByText("Read article", { exact: true }).click();
  await page.locator("button[name=archive]").click();
  await expect(page.getByRole("heading", { name: "Archive" })).toBeVisible();
  await click("Undo");
  await expect(page.getByText("Nothing archived")).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.locator(".status")).toHaveText("Synced");
  const other = await browser.newPage({
    viewport: { width: 375, height: 740 },
  });
  await other.goto("/");
  await other.getByLabel("Email address", { exact: true }).fill(email);
  await other.getByLabel("Password", { exact: true }).fill(password);
  await other.getByRole("button", { name: "Sign in", exact: true }).click();
  await other.getByLabel("Vault passphrase", { exact: true }).fill(pass);
  await other.getByRole("button", { name: "Unlock vault" }).click();
  await expect(other.getByText("Read article", { exact: true })).toBeVisible();
  await other.close();
  await page.setViewportSize({ width: 360, height: 740 });
  await click("Quick capture");
  await fill("Capture text", "Call Alex tomorrow at 10am");
  await expect(page.getByLabel("Save to")).toHaveValue("task");
  await expect(page.getByLabel("Reminder", { exact: true })).toHaveValue(
    /T10:00/,
  );
  await click("Save capture");
  await click("Tomorrow");
  await expect(
    page.getByText("Call Alex tomorrow at 10am", { exact: true }),
  ).toBeVisible();
  await click("Home");
  await expect(page.getByText("Read article", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    360,
  );
});
