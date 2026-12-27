import { it, expect } from "vitest";
import { workspace } from "../demo/workspace";
import { catalogs, preset, type Area } from "../apps/web/src/life/catalog";
import { isLink } from "../packages/schemas/collections";
import { copyGraph, type LinkedItem } from "../packages/schemas";
import {
  backupWorkspace,
  createVault,
  restoreWorkspace,
} from "../packages/crypto";

function checkData(rows: LinkedItem[]) {
  const byId = new Map(rows.map((r) => [r.id, r.value]));
  const values = [...byId.values()];
  const dbs = rows.filter((r) => r.value.kind === "database");
  const records = values.filter((v) => v.kind === "row");
  const definitions = new Set(
    values.filter((v) => v.kind === "database").map((v) => v.preset),
  );
  for (const area of Object.keys(catalogs) as Area[])
    for (const spec of catalogs[area])
      expect(definitions.has(preset(area, spec.title))).toBe(true);
  for (const { id } of dbs)
    expect(records.some((r) => r.databaseId === id)).toBe(true);
  for (const row of records)
    for (const cell of Object.values(row.cells))
      if (isLink(cell)) expect(byId.get(cell.ref)?.kind).toBe("row");
  for (const value of values) {
    if (value.kind === "finance" && value.detail.type === "Transaction") {
      const p = value.detail.post;
      for (const account of [p.from, p.to])
        if (account)
          expect(byId.get(account)).toMatchObject({
            kind: "finance",
            detail: { type: "Account" },
          });
    }
    if (value.kind === "rule") expect(value.enabled).toBe(false);
    if (value.kind === "task" && value.projectId)
      expect(byId.get(value.projectId)?.kind).toBe("project");
    if (value.kind === "event" && value.taskId)
      expect(byId.get(value.taskId)?.kind).toBe("task");
  }
}
it("populates every demo tracker and keeps links valid after encrypted restoration", async () => {
  const data = workspace(new Date(2026, 0, 1, 9));
  checkData(data);
  const pass = crypto.randomUUID();
  const { vault, key } = await createVault(pass);
  const backup = await backupWorkspace(key, vault, data);
  const restored = await restoreWorkspace(backup, pass, false);
  expect(restored.length).toBe(data.length);
  checkData(copyGraph(restored));
});
