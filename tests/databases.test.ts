import { it, expect } from "vitest";
import { compile, total } from "../packages/schemas/formula";
import {
  checked,
  database,
  display,
  field,
  record,
} from "../apps/web/src/databases/engine";
import {
  validCell,
  validateCells,
  maxFileBytes,
} from "../packages/schemas/collections";
import { copyGraph } from "../packages/schemas";
import {
  createVault,
  backupWorkspace,
  restoreWorkspace,
  sealNavigation,
  readNavigation,
} from "../packages/crypto";
it("restricts formulas to arithmetic and validates referenced inputs", () => {
  const db = checked(database("Inventory"));
  const parse = (s: string) => compile(s, db.fields);
  const cells = { [db.fields[0].id]: "3", [db.fields[1].id]: "0.1" };
  expect(parse("[Price] * [Quantity] + -(1 - 1.2)")(cells)).toBe("0.5");
  expect(parse("8/2/2")({})).toBe("2");
  expect(() => parse("1/(1-1)")({})).toThrow();
  expect(() => parse("[Price]")({})).toThrow();
  for (const s of [
    "self.x=1",
    "Math.random()",
    "1;2",
    "[Value]",
    "[Category]",
    "[Price].constructor",
    "1e20",
    "(".repeat(250),
    "2**5",
    "2 +",
    "",
  ])
    expect(() => parse(s)).toThrow();
  expect(total(["1111111111111111.01", "0.02", "#ERROR"], "Sum")).toBe(
    "1111111111111111.03",
  );
  expect(total(["0.1", "0.2"], "Average")).toBe("0.15");
});
it("checks values, filenames, option and definition constraints", () => {
  expect(validCell(field("Cost", "Currency"), "0.009")).toBe(false);
  expect(validCell(field("Progress", "Progress"), "101")).toBe(false);
  expect(validCell(field("Site", "URL"), "javascript:alert(1)")).toBe(false);
  expect(validCell(field("Date", "Date"), "2025-02-29")).toBe(false);
  const f = field("File", "Attachment"),
    g = field("Photo", "Attachment");
  const file = { filename: "a.txt", data: "A".repeat(maxFileBytes) };
  expect(() => validateCells([f, g], { [f.id]: file, [g.id]: file })).toThrow();
  const db = database("Tracker");
  db.fields.push(field("stage"));
  expect(() => checked(db)).toThrow();
  const row = record(crypto.randomUUID());
  const n = field("age", "Number");
  row.cells[n.id] = "17";
  expect(display([n], [])(row, { ...n, name: "years" })).toBe("17");
});
it("restores linked custom rows and scoped field IDs from an encrypted snapshot", async () => {
  const id = crypto.randomUUID(),
    a = crypto.randomUUID(),
    b = crypto.randomUUID(),
    pass = crypto.randomUUID();
  const { vault, key } = await createVault(pass);
  const db = database("Customer registry");
  const link = { ...field("Parent", "Relationship"), target: id };
  db.fields = [link];
  const archive = await backupWorkspace(key, vault, [
    { id, value: db },
    {
      id: a,
      value: {
        ...record(id),
        title: "Child",
        cells: { [link.id]: { ref: b } },
      },
    },
    { id: b, value: { ...record(id), title: "Parent" } },
  ]);
  expect(archive).not.toContain(db.title);
  const [definition, child, parent] = copyGraph(
    await restoreWorkspace(archive, pass),
  );
  expect(definition.id).not.toBe(id);
  expect(definition.value).toMatchObject({
    fields: [{ target: definition.id }],
  });
  expect(child.value).toMatchObject({
    databaseId: definition.id,
    cells: { [link.id]: { ref: parent.id } },
  });
  const box = JSON.stringify(await sealNavigation(key, id, { name: db.title }));
  expect(box).not.toContain(db.title);
  await expect(readNavigation(key, id, box)).resolves.toEqual({
    name: db.title,
  });
  await expect(readNavigation(key, b, box)).rejects.toThrow();
});
