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
  await page.addInitScript(() => {
    class LocalSpeech {
      static enabled = false;
      static async available(options: { processLocally: boolean }) {
        if (!options.processLocally) throw Error("Expected local speech");
        return this.enabled ? "available" : "downloadable";
      }
      static async install(options: { processLocally: boolean }) {
        if (!options.processLocally)
          throw Error("Expected offline installation");
        this.enabled = true;
        return true;
      }
      processLocally = false;
      onresult?: (e: { results: { transcript: string }[][] }) => void;
      onend?: () => void;
      start() {
        if (!this.processLocally) throw Error("Expected local speech");
      }
      stop() {
        this.onresult?.({
          results: [
            [{ transcript: "Please add a task to call Sam tomorrow." }],
          ],
        });
        this.onend?.();
      }
      abort() {
        this.stop();
      }
    }
    class CloudOnlySpeech {
      static async available() {
        return "available";
      }
      start() {
        throw Error("Remote speech is disabled");
      }
    }
    Object.defineProperty(window, "SpeechRecognition", {
      value: sessionStorage.cloudOnly ? CloudOnlySpeech : LocalSpeech,
    });
    Object.defineProperty(window, "webkitSpeechRecognition", {
      value: undefined,
    });
  });
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await click("Create account");
  await fill("Email address", randomUUID() + "@example.org");
  await fill("Password", randomUUID());
  await fill("Vault passphrase", pass);
  await click("Create account");
  await click("I saved my key");
  await click("Assistant");
  await click("Enable dictation");
  await click("Start dictation");
  await click("Cancel");
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue("");
  await click("Start dictation");
  await click("Finish");
  await expect(page.getByText(/Create task · call Sam/)).toBeVisible();
  await expect(page.getByLabel("Message", { exact: true })).toHaveValue(
    "Please add a task to call Sam tomorrow.",
  );
  await fill("Message", "Delete task call Sam");
  await expect(page.getByRole("button", { name: "Apply changes" })).toHaveCount(
    0,
  );
  await click("Preview or search");
  await expect(page.getByText(/No exact task/)).toBeVisible();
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
  await page.evaluate(() => {
    sessionStorage.cloudOnly = "yes";
  });
  await page.reload();
  await fill("Vault passphrase", pass);
  await click("Unlock vault");
  await expect(
    page.getByRole("button", { name: "Assistant", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Control+Shift+A");
  await expect(page.getByText(/On-device speech is unavailable/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Start dictation" }),
  ).toHaveCount(0);
  await expect(page.getByText("Undo previous changes").last()).toBeAttached();
  await fill("Message", "Note: My new note\nTask: Review tomorrow");
  await click("Preview or search");
  page.once("dialog", (d) => d.accept());
  await click("Apply changes");
  await expect(page.getByText(/Saved locally · 2 records/)).toBeVisible();
  await fill("Message", "Update my note My new note to say Bring boots");
  await click("Preview or search");
  page.once("dialog", (d) => d.accept());
  await click("Apply changes");
  await expect(page.getByText(/Saved locally · 1 record/)).toBeVisible();
  await fill("Message", "Read my note My new note");
  await click("Preview or search");
  await expect(
    page.getByText("My new note · Bring boots", { exact: true }),
  ).toBeVisible();
  await fill("Message", "Delete note My new note");
  await click("Preview or search");
  page.once("dialog", (d) => d.accept());
  await click("Apply changes");
  await expect(page.getByText(/Saved locally · 1 record/)).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await click("Undo assistant changes");
  await expect(page.getByText(/Undone · 1 record/)).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.locator(".status")).toHaveText("Synced");
  await click("Tasks");
  await expect(page.getByText("Review", { exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});
