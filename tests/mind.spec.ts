import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("documents, private journals, courses, offline study and reading", async ({
  page,
}) => {
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  const fill = (name: string, value: string) =>
    page.getByLabel(name, { exact: true }).fill(value);
  const pass = randomUUID(),
    key = randomUUID();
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
  await click("Mind");
  await click("New entry");
  await fill("Title", "Personal reflection");
  await fill("Body", "private words");
  await page.getByLabel("Lock with a separate passphrase").check();
  await fill("Entry passphrase", key);
  await fill("Confirm entry passphrase", key);
  await click("Save entry");
  await page.getByText("Locked entry", { exact: true }).click();
  await fill("Entry passphrase", key);
  await click("Unlock entry");
  await expect(page.getByLabel("Body", { exact: true })).toHaveValue(
    "private words",
  );
  await click("Close editor");
  await click("Knowledge base");
  await click("New article");
  await fill("Title", "Physics");
  await fill("Body", "## Mechanics\n\nAn example");
  await click("Rich text");
  await expect(page.locator(".tiptap h2")).toHaveText("Mechanics");
  await page.locator(".tiptap").press("Control+End");
  await page.keyboard.type(" of motion");
  await expect(page.getByText("Saved locally", { exact: true })).toBeVisible();
  await click("Close editor");
  await page.getByText("Physics", { exact: true }).click();
  await expect(page.getByLabel("Body", { exact: true })).toHaveValue(
    /of motion/,
  );
  await fill("Body", "Edited");
  await click("Save article");
  await page.getByText("Physics", { exact: true }).click();
  await page.getByText(/Version history/).click();
  await page
    .getByRole("button", { name: /Restore .*Physics/ })
    .first()
    .click();
  await expect(page.getByLabel("Body", { exact: true })).toHaveValue(
    /of motion/,
  );
  await click("Save article");
  await click("Ideas");
  await click("New idea");
  await fill("Title", "Daily experiment");
  await fill("Body", '<img src="/not-a-resource" onerror="alert(1)">');
  await click("Rich text");
  await expect(page.locator(".tiptap")).toContainText("<img");
  await expect(page.locator(".tiptap img")).toHaveCount(0);
  await click("Save idea");
  await click("Principles");
  await click("New principle");
  await fill("Title", "Test assumptions");
  await page.getByText(/Page links and backlinks/).click();
  await page
    .getByRole("combobox", { name: "Link a page" })
    .selectOption({ label: "Daily experiment" });
  await click("Save principle");
  await click("Ideas");
  await page.getByText("Daily experiment", { exact: true }).click();
  await page.getByText(/Page links and backlinks/).click();
  await expect(page.getByText("Linked from Test assumptions")).toBeVisible();
  await click("Close editor");
  await click("Learning");
  await click("New course");
  await fill("Title", "Space");
  await page.getByLabel(/Lessons ·/).fill("Orbits / Gravity\nOrbits / Planets");
  await click("Save course");
  await page.getByLabel("Gravity").click();
  await expect(page.getByText("1 / 2 lessons")).toBeVisible();
  await click("Log study");
  await fill("Minutes", "25");
  await click("Save session");
  await expect(page.getByText(/25 min/).first()).toBeVisible();
  await click("Add flashcard");
  await fill("Title", "Our planet?");
  await fill("Answer", "Earth");
  await click("Save flashcard");
  await click("Show answer");
  await expect(page.getByText("Earth", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: /Good 2d/ }).click();
  await expect(page.getByText(/All caught up/)).toBeVisible();
  await expect(page.locator(".status")).toHaveText("Synced");
  await page.context().setOffline(true);
  await page.reload();
  await fill("Vault passphrase", pass);
  await click("Unlock vault");
  await page.setViewportSize({ width: 375, height: 780 });
  await click("Open menu");
  await click("Mind");
  await click("Books");
  await click("New book");
  await fill("Title", "A long read");
  await fill("Total pages (0 if unknown)", "200");
  await click("Save book");
  await click("Log reading");
  await fill("Minutes", "10");
  await fill("Page reached", "21");
  await click("Save session");
  await expect(page.getByText("21 / 200 pages")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await click("Flashcards");
  await expect(page.getByText(/All caught up/)).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.locator(".status")).toHaveText("Synced");
  expect(errors).toEqual([]);
});
