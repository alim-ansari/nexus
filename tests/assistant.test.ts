import { it, expect } from "vitest";
import {
  review,
  sameProposal,
  interpret,
  split,
} from "../apps/web/src/assistant/commands";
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

function request(text: string, ...entries: Entry[]) {
  return review(text, entries, "INR", "", date);
}
function changed(text: string, ...entries: Entry[]): Entry {
  const plan = request(text, ...entries);
  expect(plan.blocked, plan.messages.join(" ")).toBe(false);
  expect(plan.changes).toHaveLength(1);
  const { id, value } = plan.changes[0];
  return { local: { id }, value } as Entry;
}
it("understands everyday task requests and preserves the record when editing", () => {
  const task = changed("Can you please add a task to buy milk tomorrow?");
  expect(task.value).toMatchObject({
    kind: "task",
    title: "buy milk",
    due: "2026-03-03",
  });
  expect(request("Show my tasks for tomorrow", task).sources).toEqual([task]);
  expect(request("Read my task Buy Milk.", task).sources).toEqual([task]);
  const moved = changed("Move buy milk to Friday at five PM", task);
  expect(moved.value).toMatchObject({
    due: "2026-03-06",
    remindAt: +new Date(2026, 2, 6, 17),
  });
  expect(moved.local.id).toBe(task.local.id);
  const done = changed("Mark buy milk as done", moved);
  expect(done.value).toMatchObject({ completed: +date });
  const again = changed("Reopen the task buy milk", done);
  const renamed = changed("Rename task buy milk to buy bread", again);
  expect(changed("Delete the task buy bread", renamed).value).toBeNull();
});
it("reads and edits a note by title, retaining its text history", () => {
  const note = changed("Take a note called Packing saying Bring shoes.");
  expect(request("Read my note Packing", note).messages).toEqual([
    "Packing · Bring shoes",
  ]);
  const updated = changed("Update my note Packing to say Bring boots", note);
  expect(updated.value).toMatchObject({
    body: "Bring boots",
    versions: [{ body: "Bring shoes" }],
  });
  const more = changed("Add socks to my note Packing", updated);
  const renamed = changed("Rename my note Packing to Travel", more);
  expect(renamed.value).toMatchObject({
    title: "Travel",
    body: "Bring boots\nsocks",
  });
  expect(changed("Delete my note Travel", renamed).value).toBeNull();
});
it("blocks changes with conflicts, ambiguous or partial names and unknown actions", () => {
  const a = changed("Add a task to buy milk"),
    b = changed("Task: Buy Milk!");
  for (const plan of [
    request("delete task buy", a),
    request("delete task buy milk", a, b),
    request("delete task buy milk", a, { ...b, remote: b.local }),
    request("delete everything"),
    request("Task: run\nDelete everything"),
    request("Move buy milk to Monday or Tuesday", a),
    request("Remind me to run tomorrow"),
  ]) {
    expect(plan.blocked, plan.messages.join(" ")).toBe(true);
  }
  expect(
    request("Search for eggs, and delete task buy milk", a).changes,
  ).toHaveLength(0);
  expect(
    changed(
      "Create a new note called List saying eggs and delete task buy milk",
      a,
    ).value,
  ).toMatchObject({ kind: "note", body: "eggs and delete task buy milk" });
  expect(request("Add 2 eggs", a).changes).toHaveLength(0);
});

it("distinguishes completion dates from due dates and supports speech variations", () => {
  const a = changed(
    "Hey Nexus, could you please add buy milk to my to-do list tomorrow?",
  );
  expect(a.value).toMatchObject({ title: "buy milk", due: "2026-03-03" });
  const done = changed("Complete buy milk", a);
  const b = changed("I have to buy bread today");
  expect(request("What did I complete today?", done, b).sources).toEqual([
    done,
  ]);
  expect(request("Show my completed tasks today", done, b).sources).toEqual([
    done,
  ]);
  expect(request("What's on my list today?", done, b).sources).toEqual([b]);
  expect(request("Show all my tasks", done, b).sources).toHaveLength(2);
  expect(request("Show me my task buy bread", b).sources).toEqual([b]);
  expect(
    changed("Change the due date of buy bread to Friday", b).value,
  ).toMatchObject({ due: "2026-03-06" });
  expect(changed("Make a note that the gate is open").value).toMatchObject({
    title: "the gate is open",
  });
  expect(
    request("Move unfinished tasks to Friday", b, { ...a, remote: a.local })
      .blocked,
  ).toBe(true);
});

it("rejects partial batches and rechecks targets after sync", () => {
  const first = changed("Task: collect bags");
  const duplicate = changed("Task: collect bags");
  const query = "Delete task collect bags";
  const initial = request(query, first);
  expect(sameProposal(initial, request(query, first))).toBe(true);
  expect(sameProposal(initial, request(query, first, duplicate))).toBe(false);
  expect(sameProposal(initial, request(query, duplicate))).toBe(false);
  expect(request(query + "\nsomething unclear", first)).toMatchObject({
    blocked: true,
    changes: [],
  });
  expect(request(query + "\ndelete task missing", first)).toMatchObject({
    blocked: true,
    changes: [],
  });
  expect(
    sameProposal(request("Task: collect bags"), request("Task: collect bags")),
  ).toBe(true);
});
