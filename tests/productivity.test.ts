import { expect, it } from "vitest";
import {
  create,
  convert,
  day,
  includesTask,
  matches,
  scheduled,
  toggle,
} from "../apps/web/src/productivity/engine";
import { item, payload, type Operation, type Task } from "../packages/schemas";
import { backup, createVault, decrypt, restore } from "../packages/crypto";
const now = new Date(2026, 11, 31, 20).getTime();
const task = {
  ...create("task", "Review", now),
  due: "2026-12-31",
  repeat: "Daily",
  remindAt: now,
} as Task;
it("uses local calendar dates and keeps a recurring task in the same record", () => {
  expect(includesTask(task, "Today", now)).toBe(true);
  const next = toggle(task, now);
  expect(next.due).toBe("2027-01-01");
  expect(includesTask(next, "Tomorrow", now)).toBe(true);
  expect(next.history).toEqual([now]);
  expect(new Date(next.remindAt!).getHours()).toBe(20);
  expect(day(next.remindAt!)).toBe(next.due);
  expect(
    toggle({ ...task, due: "2024-01-31", repeat: "Monthly" }, now).due,
  ).toBe("2024-02-29");
  expect(toggle({ ...task, repeat: "Weekly" }, now).due).toBe("2027-01-07");
  expect(item.safeParse({ ...task, due: null }).success).toBe(false);
  expect(item.safeParse({ ...task, due: "2026-02-30" }).success).toBe(false);
});
it("excludes archived and completed tasks from reminders and supports reopening", () => {
  const done = toggle({ ...task, repeat: "Never" }, now);
  expect(scheduled(done)).toBe(false);
  expect(scheduled(toggle(done, now))).toBe(true);
  expect(scheduled({ ...task, archived: true })).toBe(false);
  expect(scheduled({ ...task, remindAt: null })).toBe(false);
});
it("processes inbox items without losing tags, body or reminder", () => {
  const inbox = {
    ...create("inbox", "New idea"),
    body: "Read more",
    tags: ["Study"],
    remindAt: now,
  };
  const value = convert(inbox, "task");
  const { updated, ...fields } = inbox;
  expect(value).toMatchObject({ ...fields, kind: "task" });
  expect(value.updated).toBeGreaterThanOrEqual(updated);
  const entry = { local: {} as Operation, value };
  expect(matches(entry, "idea more #study", "task")).toBe(true);
  expect(matches(entry, "#stud")).toBe(false);
  expect(matches(entry, "idea", "inbox")).toBe(false);
});
it("migrates authentic phase 1 ciphertext and backups and round trips mixed workspace items", async () => {
  const { key, vault, secret } = await createVault(crypto.randomUUID());
  const old = { title: "Legacy", body: "Private", updated: now };
  const migrated = { ...create("note", old.title, now), body: old.body };
  const meta = {
    version: 1 as const,
    id: crypto.randomUUID(),
    operation: crypto.randomUUID(),
    revision: 1,
    device: crypto.randomUUID(),
  };
  const utf = new TextEncoder();
  async function seal(value: unknown, bindings: unknown[]) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const additionalData = utf.encode(
      JSON.stringify(["NEXUS", 1, ...bindings]),
    );
    const bytes = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData },
      key,
      utf.encode(JSON.stringify(value)),
    );
    return {
      nonce: Buffer.from(iv).toString("base64"),
      ciphertext: Buffer.from(bytes).toString("base64"),
    };
  }
  const sealed = await seal(old, [
    vault.id,
    "record",
    meta.id,
    1,
    meta.device,
    meta.operation,
  ]);
  expect(await decrypt(key, vault.id, { ...meta, ...sealed })).toEqual(
    migrated,
  );
  const archive = {
    format: "nexus-notes-1",
    vault,
    ...(await seal([old], ["backup", vault])),
  };
  expect(await restore(JSON.stringify(archive), secret, true)).toEqual([
    migrated,
  ]);
  const items = [migrated, task, create("inbox", "Thought")];
  const saved = await backup(key, vault, items);
  expect(await restore(saved, secret, true)).toEqual(items);
  expect(payload.safeParse({ ...old, schema: 3 }).success).toBe(false);
  expect(payload.parse(null)).toBeNull();
});

it("applies quiet hours across midnight and advances all recurring reminders", async () => {
  const { quietAt } =
    await import("../apps/web/src/productivity/Notifications");
  expect(quietAt("23:45", "22:00", "06:00")).toBe(true);
  expect(quietAt("06:00", "22:00", "06:00")).toBe(false);
  expect(quietAt("12:00", "00:00", "00:00")).toBe(false);
  const next = toggle({ ...task, extraReminders: [now + 60000] }, now);
  expect(next.extraReminders?.[0]).toEqual(
    new Date(2027, 0, 1, 20, 1).getTime(),
  );
});
