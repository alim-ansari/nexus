import { catalogs, type Area } from "../apps/web/src/life/catalog";
import { it, expect } from "vitest";
import {
  body,
  build,
  metric,
  sleepMinutes,
  validateLog,
} from "../apps/web/src/life/catalog";
import { record, checked } from "../apps/web/src/databases/engine";
it("checks all Body definitions and validates overnight sleep", () => {
  for (const spec of body) checked(build("body", spec));
  const db = build(
    "body",
    body.find((s) => s.title === "Sleep")!,
  );
  const row = record(crypto.randomUUID());
  row.cells[metric(db, "Bedtime")!.id] = "2026-12-26T23:45";
  row.cells[metric(db, "Wake time")!.id] = "2026-12-26T06:45";
  expect(() => validateLog(db, row)).toThrow();
  row.cells[metric(db, "Wake time")!.id] = "2026-12-27T06:45";
  expect(sleepMinutes(db, row)).toBe(420);
});
it("validates every collection and the job board", () => {
  for (const area of Object.keys(catalogs) as Area[])
    for (const spec of catalogs[area]) checked(build(area, spec));
  expect(build("career", catalogs.career[0]).views[0].layout).toBe("Kanban");
});
