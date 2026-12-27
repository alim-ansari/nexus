import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import {
  copyGraph,
  item,
  type Operation,
  type RecordOf,
} from "../packages/schemas";
import {
  backupWorkspace,
  createVault,
  restoreWorkspace,
} from "../packages/crypto";
import { create } from "../apps/web/src/productivity/engine";
import {
  capacity,
  instant,
  occurrences,
  elapsed,
  habitStats,
  type Row,
} from "../apps/web/src/planning/engine";
import { parseCalendar, exportCalendar } from "../apps/web/src/planning/ics";
const zone = "America/New_York";
const wall = (s: string) => instant(s, zone);
function event(options: Partial<RecordOf<"event">> = {}): Row<"event"> {
  const value = create("event", "Review, plans") as RecordOf<"event">;
  return {
    local: { id: randomUUID() } as Operation,
    value: {
      ...value,
      start: wall("2026-03-07T09:00"),
      end: wall("2026-03-07T10:00"),
      zone,
      ...options,
    },
  };
}
it("keeps wall time over DST, rejects absent times and respects the final date", () => {
  const entry = event({ repeat: "Daily", until: "2026-03-09" });
  const times = occurrences(
    entry,
    wall("2026-03-07T00:00"),
    wall("2026-03-12T00:00"),
  );
  expect(times).toHaveLength(3);
  expect(times[1].start - times[0].start).toBe(23 * 3600000);
  expect(times[1].start).toBe(wall("2026-03-08T09:00"));
  expect(() => wall("2026-03-08T02:30")).toThrow();
  expect(
    item.safeParse({ ...entry.value, end: entry.value.start }).success,
  ).toBe(false);
});
it("clips work windows, counts overlapping minutes once and suggests only real gaps", () => {
  const a = event(),
    b = event(),
    c = event();
  const result = capacity(
    [
      { entry: a, start: -60000, end: 180000 },
      { entry: b, start: 120000, end: 240000 },
      { entry: c, start: 300000, end: 360000 },
    ],
    0,
    360000,
  );
  expect(result.busy).toBe(5);
  expect(result.free).toBe(1);
  expect(result.clashes).toEqual(new Set([a.local.id, b.local.id]));
  expect(result.gaps).toEqual([{ start: 240000, end: 300000 }]);
});
it("round trips timed and floating all-day ICS entries without moving dates", () => {
  const entry = event();
  const all = event({
    allDay: true,
    zone: "UTC",
    start: Date.UTC(2026, 2, 7),
    end: Date.UTC(2026, 2, 8),
  });
  const slots = [
    ...occurrences(entry, 0, Date.UTC(2027, 0, 1)),
    ...occurrences(all, 0, Date.UTC(2027, 0, 1)),
  ];
  const restored = parseCalendar(exportCalendar(slots));
  for (const [i, e] of [entry, all].entries())
    expect(restored[i]).toMatchObject({
      start: e.value.start,
      end: e.value.end,
      title: e.value.title,
      allDay: e.value.allDay,
    });
});
it("preserves links between imported records and isolates them from live ids", async () => {
  const goal = randomUUID(),
    project = randomUUID(),
    task = randomUUID();
  const vault = await createVault(randomUUID());
  const rows = [
    { id: goal, value: create("goal", "Goal") },
    {
      id: project,
      value: {
        ...(create("project", "Project") as RecordOf<"project">),
        goalId: goal,
      },
    },
    {
      id: task,
      value: {
        ...(create("task", "Task") as RecordOf<"task">),
        projectId: project,
      },
    },
  ];
  const json = await backupWorkspace(vault.key, vault.vault, rows);
  const copies = copyGraph(await restoreWorkspace(json, vault.secret, true));
  expect(copies[0].id).not.toBe(goal);
  expect(copies[1].value).toMatchObject({ goalId: copies[0].id });
  expect(copies[2].value).toMatchObject({ projectId: copies[1].id });
});
it("counts scheduled days, excludes skips and handles zero for a reduction goal", () => {
  const habit = create("habit", "Less") as RecordOf<"habit">;
  const h = {
    ...habit,
    reduce: true,
    target: 0,
    startDay: "2026-01-01",
    log: { "2026-01-01": 0, "2026-01-02": "Travel", "2026-01-03": 0 },
  };
  expect(habitStats(h, +new Date(2026, 0, 3))).toMatchObject({
    percent: 100,
    streak: 2,
  });
  expect(
    habitStats(
      { ...h, log: { ...h.log, "2026-01-03": 1 } },
      +new Date(2026, 0, 3),
    ).percent,
  ).toBe(50);
});
it("calculates elapsed time after a reload, preserves pauses and caps countdowns", () => {
  const v = create("focus", "Test", 1000) as RecordOf<"focus">;
  expect(elapsed({ ...v, elapsed: 3000 }, 5000)).toBe(7000);
  expect(elapsed({ ...v, runningSince: null, elapsed: 3000 }, 5000)).toBe(3000);
  expect(elapsed({ ...v, minutes: 1 }, 99000)).toBe(60000);
});
it("reads Phase 2 task fields without requiring a project or estimate", () => {
  const old = {
    kind: "task",
    schema: 2,
    updated: Date.now(),
    title: "Existing",
    body: "",
    tags: [],
    remindAt: null,
    archived: false,
    due: null,
    priority: "High",
    repeat: "Never",
    completed: null,
    history: [],
  };
  expect(item.parse(old)).toEqual(old);
});
