import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("two devices, recovery, offline persistence and competing branches", async ({
  browser,
  page: a,
}) => {
  const b = await browser.newPage({ viewport: { width: 375, height: 740 } });
  const email = randomUUID() + "@example.org",
    password = randomUUID(),
    pass = randomUUID();
  const click = async (p: Page, name: string) => {
    await p.getByRole("button", { name, exact: true }).click();
    if (
      ["Save note", "Delete", "Keep both", "Keep server version"].includes(name)
    )
      await expect(
        p.getByRole("heading", { name: "Private notes" }),
      ).toBeVisible();
  };
  const fill = (p: Page, name: string, value: string) =>
    p.getByLabel(name, { exact: true }).fill(value);
  const credentials = async (p: Page) => {
    await fill(p, "Email address", email);
    await fill(p, "Password", password);
  };
  const sync = async (p: Page) => {
    await expect(p.locator(".status")).toHaveText("Synced");
  };
  await a.goto("/");
  await a.evaluate(() => navigator.serviceWorker.ready.then(() => true));

  await click(a, "Switch to dark theme");
  await click(a, "Create account");
  await credentials(a);
  await fill(a, "Vault passphrase", pass);
  await click(a, "Create account");
  const secret = await a.locator("code").innerText();
  await click(a, "I saved my key");
  await click(a, "New note");
  await fill(a, "Title", "First");
  await fill(a, "Note body", "Private");
  await click(a, "Save note");
  await sync(a);
  await b.goto("/");
  await credentials(b);
  await click(b, "Sign in");
  await click(b, "Use recovery key");
  await fill(b, "Recovery key", secret);
  await click(b, "Unlock vault");
  await click(b, "Private notes");
  await expect(b.getByText("First", { exact: true })).toBeVisible();
  expect(await b.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await a.context().setOffline(true);
  await a.getByText("First", { exact: true }).click();
  await fill(a, "Title", "Local");
  await click(a, "Save note");
  await click(a, "New note");
  await fill(a, "Title", "Offline creation");
  await click(a, "Save note");
  await expect(a.getByText("Offline creation")).toBeVisible();
  await a.reload();
  await fill(a, "Vault passphrase", pass);
  await click(a, "Unlock vault");
  await click(a, "Private notes");
  await expect(a.getByText("Local", { exact: true })).toBeVisible();
  await b.getByText("First", { exact: true }).click();
  await fill(b, "Title", "Remote");
  await click(b, "Save note");
  await sync(b);
  await a.context().setOffline(false);
  await a.getByText(/Conflict detected/).click();
  await a.getByText("Conflict · Review versions").click();
  await click(a, "Keep both");
  await sync(a);
  for (const title of ["Offline creation", "Local", "Remote"])
    await expect(b.getByText(title, { exact: true })).toBeVisible();
  await b.getByText("Local", { exact: true }).click();
  b.once("dialog", (d) => d.accept());
  await click(b, "Delete");
  await sync(b);
  await expect(a.getByText("Local", { exact: true })).toHaveCount(0);
  await a.context().setOffline(true);
  await a.getByText("Remote", { exact: true }).click();
  a.once("dialog", (d) => d.accept());
  await click(a, "Delete");
  await expect(a.getByText("Remote", { exact: true })).toHaveCount(0);
  await b.getByText("Remote", { exact: true }).click();
  await fill(b, "Title", "Retained");
  await click(b, "Save note");
  await sync(b);
  await a.context().setOffline(false);
  await a.getByText(/Conflict detected/).click();
  await a.getByText("Conflict · Review versions").click();
  await click(a, "Keep server version");
  await expect(a.getByText("Retained", { exact: true })).toBeVisible();
  await click(a, "Settings");
  const download = a.waitForEvent("download");
  await click(a, "Download backup");
  await a.locator("#archive").setInputFiles(await (await download).path());
  await fill(a, "Backup passphrase", pass);
  a.once("dialog", (d) => d.accept());
  await click(a, "Preview restore");
  await expect(a.getByText("Restored 2 items.")).toBeVisible();
  await click(a, "Private notes");
  await expect(a.getByText("Retained", { exact: true })).toHaveCount(2);
  await sync(a);
  await click(a, "Tasks");
  await click(a, "New task");
  await fill(a, "Title", "Shared task");
  await click(a, "Save task");
  await click(b, "Tasks");
  await click(b, "Complete Shared task");
  await click(a, "Completed");
  await expect(a.getByText("Shared task", { exact: true })).toBeVisible();
  await click(a, "Sign out");
  await expect(a.getByText("Welcome back")).toBeVisible();
  await b.close();
});
