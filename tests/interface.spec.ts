import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("mobile editing, dashboard preferences and resizing with the menu open", async ({
  page,
}) => {
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const field = (name: string) => page.getByLabel(name, { exact: true });
  const fits = async () =>
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await button("Create account").click();
  await field("Email address").fill(randomUUID() + "@example.org");
  await field("Password").fill(randomUUID());
  await field("Vault passphrase").fill(randomUUID());
  await fits();
  await button("Create account").click();
  await button("I saved my key").click();
  await button("New task").click();
  await expect(button("Save task")).toBeInViewport({ ratio: 1 });
  await expect(field("Tags")).toBeHidden();
  await field("Title").fill("Review inventory");
  const options = page.getByText("Reminders & tags", { exact: true });
  await options.click();
  await field("Tags").fill("inventory");
  await options.click();
  await button("Save task").click();
  await expect(page.getByText("#inventory")).toBeVisible();
  await button("Search workspace").click();
  await page.getByRole("combobox", { name: "Search in" }).selectOption("task");
  await page
    .getByRole("textbox", { name: "Search workspace" })
    .fill("#inventory");
  await page
    .getByRole("dialog")
    .getByText("Review inventory", { exact: true })
    .click();
  await expect(field("Tags")).toHaveValue("inventory");
  await button("Close editor").click();
  await button("Home").click();
  await button("Customize dashboard").click();
  await button("Schedule").click();
  await expect(page.locator(".agenda")).toHaveCount(0);
  await button("Reset layout").click();
  await button("Customize dashboard").click();
  await page.locator(".week button:not([aria-current])").first().click();
  const date = await page
    .locator(".week [aria-pressed=true]")
    .getAttribute("title");
  await button("Open planner").click();
  await expect(
    page.getByRole("heading", { name: date!, exact: true }),
  ).toBeVisible();
  await fits();
  await button("Open menu").click();
  await expect(button("Close menu")).toBeFocused();
  await page.setViewportSize({ width: 820, height: 720 });
  await expect(page.locator("main")).not.toHaveAttribute("inert");
  await button("Settings").click();
  await page.getByText("Device, storage and data export").click();
  await page.getByLabel("Display size").selectOption("Largest");
  await page.setViewportSize({ width: 320, height: 660 });
  await fits();
  await button("Home").click();
  await fits();
});
