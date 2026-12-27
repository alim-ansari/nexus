import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("plan linked work, schedule time, log a routine and resume a timer offline", async ({
  page,
}) => {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const fill = (name: string, value: string) =>
    page.getByLabel(name, { exact: true }).fill(value);
  const pass = randomUUID();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.text().includes("FullCalendar could not")) errors.push(m.text());
  });
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await click("Create account");
  await fill("Email address", randomUUID() + "@example.org");
  await fill("Password", randomUUID());
  await fill("Vault passphrase", pass);
  await click("Create account");
  await click("I saved my key");
  await click("Plan");
  await page.getByLabel("Planning horizon").selectOption("Quarter");
  await expect(page.getByText(/0 plans/)).toBeVisible();
  await click("Goals");
  await click("New goal");
  await fill("Title", "Read ten books");
  await fill("Target", "10");
  await fill("Unit", "books");
  await fill("Current progress", "3");
  await click("Save goal");
  await expect(page.getByText("3 / 10 books")).toBeVisible();
  await click("Add project");
  await fill("Title", "Reading group");
  await click("Save project");
  await click("Add task");
  await fill("Title", "Read chapter");
  await fill("Estimate (minutes)", "40");
  await click("Save task");
  await click("Plan");
  await click("Projects");
  await expect(page.getByText("Read chapter")).toBeVisible();
  await page.getByRole("navigation").getByText("Plan").click();
  const tomorrow = await page.evaluate(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return new Date(+d - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  });
  await fill("Selected date", tomorrow);
  await click("Block 09:00");
  await click("Save event");
  await expect(
    page.locator(".fc-event-title").filter({ hasText: "Read chapter" }).first(),
  ).toBeVisible();
  await page.getByLabel("Calendar view").selectOption("timeGridWeek");
  await expect(page.locator(".fc-timegrid-event").first()).toBeVisible();
  await page.getByRole("navigation").getByText("Plan").click();
  await expect(page.getByText(/40 min scheduled/)).toBeVisible();
  await click("Today");
  await click("Habits");
  await click("New habit");
  await fill("Title", "Read pages");
  await fill("Target", "5");
  await click("Save habit");
  await click("Routines");
  await click("New routine");
  await fill("Title", "After tea");
  await page.getByLabel("Add habit").selectOption({ label: "Read pages" });
  await click("Save routine");
  await click("Log");
  await expect(page.getByText(/Target met/)).toBeVisible();
  await click("Habits");
  await expect(page.getByText(/100% over/)).toBeVisible();
  await click("Focus");
  await page.getByRole("combobox", { name: "Timer" }).selectOption("Stopwatch");
  await page.getByLabel("Linked task").selectOption({ label: "Read chapter" });
  await click("Start timer");
  await expect(page.locator(".timer")).toBeVisible();
  await expect(page.locator(".timer")).not.toHaveText("00:00:00");
  await page.context().setOffline(true);
  await page.reload();
  await fill("Vault passphrase", pass);
  await click("Unlock vault");
  await page.getByText(/Timer running/).click();
  await click("Pause");
  await expect(page.locator(".timer")).not.toHaveText("00:00:00");
  await click("Resume");
  await click("Finish session");
  await expect(page.getByText("Session history")).toBeVisible();
  await page.setViewportSize({ width: 375, height: 780 });
  await click("Calendar");
  await expect(page.locator(".fc-view")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await page.context().setOffline(false);
  await expect(page.locator(".status")).toHaveText("Synced");
  expect(errors).toEqual([]);
});
