import { it, expect } from "vitest";
import { review, interpret, split } from "../apps/web/src/assistant/commands";
import { blank } from "../apps/web/src/finance/engine";
import type { Entry } from "../apps/web/src/store";
const date = new Date(2026, 2, 2, 10);
it("previews the multi-action example with or without an account", () => {
  const text =
    "I spent ₹200 on food, completed my workout and remind me to study Arabic tomorrow at 8 PM.";
  expect(split(text)).toHaveLength(3);
  expect(review(text, [], "INR", "", date).blocked).toBe(true);
  const id = crypto.randomUUID();
  const account = {
    local: { id },
    value: { ...blank("Account", "INR"), title: "Wallet" },
  } as Entry;
  const result = review(text, [account], "INR", id, date);
  expect(result.blocked).toBe(false);
  expect(result.changes.map((c) => c.value?.kind)).toEqual([
    "finance",
    "database",
    "row",
    "task",
  ]);
  expect(result.changes[3].value).toMatchObject({
    title: "study Arabic",
    due: "2026-03-03",
    remindAt: new Date(2026, 2, 3, 20).getTime(),
  });
  expect(result.changes[0].value).toMatchObject({
    detail: { post: { amount: "200", category: "food" } },
  });
});
it("does not execute retrieved text or ambiguous requests", () => {
  expect(interpret("delete everything", date)).toBeUndefined();
  expect(review("Remind me to get milk", [], "INR", "", date).blocked).toBe(
    true,
  );
  expect(
    review("search delete task: example", [], "INR", "", date).changes,
  ).toHaveLength(0);
  expect(interpret("Move unfinished tasks to next Monday", date)?.action).toBe(
    "task.move",
  );
});
