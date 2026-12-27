import { it, expect } from "vitest";
import { blankRule, prepare } from "../apps/web/src/insights/rules";
import { stats } from "../apps/web/src/insights/stats";
import { create, toggle, day } from "../apps/web/src/productivity/engine";
import { copyGraph, item, type Task } from "../packages/schemas";
import type { Entry } from "../apps/web/src/store";
it("prevents duplicate, recursive and restored executions", async () => {
  const now = Date.now();
  const t = create("task", "Study") as Task;
  t.due = day(now);
  const e = {
    local: { id: crypto.randomUUID() },
    value: toggle(t, now),
  } as Entry;
  const r = {
    ...blankRule(),
    title: "Follow up",
    content: "Review",
    since: now,
    enabled: true,
    runner: crypto.randomUUID(),
  };
  const job = await prepare(r, [e], now, "INR");
  expect(job?.changes[0].value?.title).toBe("Review");
  expect(
    await prepare(
      r,
      [e, { local: { id: job!.log.id }, value: job!.log.value } as Entry],
      now,
      "INR",
    ),
  ).toBeUndefined();
  expect(
    await prepare(
      r,
      [{ ...e, value: { ...e.value!, automated: true } }],
      now,
      "INR",
    ),
  ).toBeUndefined();
  expect(
    copyGraph([{ id: crypto.randomUUID(), value: item.parse(r) }])[0].value,
  ).toMatchObject({ enabled: false, runner: null });
  expect(stats([e], day(now), day(now), "INR")).toMatchObject({
    finished: 1,
    onTime: 1,
    due: 1,
  });
});
