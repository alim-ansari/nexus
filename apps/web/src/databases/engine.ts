import { item, type RecordOf } from "../../../../packages/schemas";
import {
  derived,
  isFile,
  isLink,
  numeric,
  validCell,
  type Field,
  type SavedView,
} from "../../../../packages/schemas/collections";
import { compile, compare } from "../../../../packages/schemas/formula";
import { dateKey, type Row } from "../planning/engine";
export type Database = RecordOf<"database">;
export type Data = RecordOf<"row">;
export type RecordEntry = Row<"row">;
export type Definition = Row<"database">;
const id = () => crypto.randomUUID();
const base = () => ({
  schema: 2 as const,
  title: "",
  updated: Date.now(),
  body: "",
  remindAt: null,
  tags: [],
  archived: false,
});
export function field(name = "", type: Field["type"] = "Text"): Field {
  return {
    id: id(),
    name,
    type,
    required: false,
    retired: false,
    options: type === "Status" ? ["Planned", "Active", "Done"] : [],
    expression: "",
    target: null,
    currency: "INR",
  };
}
export function view(): SavedView {
  return {
    id: id(),
    name: "All records",
    layout: "Table",
    filter: "",
    filterBy: null,
    sort: null,
    descending: false,
    group: null,
    date: null,
    measure: null,
    hidden: [],
    aggregate: "Count",
  };
}
export function database(title = ""): Database {
  const fields =
    title === "Inventory"
      ? [
          field("Quantity", "Counter"),
          field("Price", "Currency"),
          { ...field("Value", "Formula"), expression: "[Quantity] * [Price]" },
          field("Category"),
        ]
      : title === "Tracker"
        ? [
            field("Stage", "Status"),
            field("Due", "Date"),
            field("Progress", "Progress"),
            field("Notes", "Long text"),
          ]
        : [];
  return {
    ...base(),
    kind: "database",
    title,
    icon: title === "Inventory" ? "Box" : title ? "List" : "Database",
    pinned: false,
    fields,
    views: [view()],
  };
}
export function record(databaseId: string, template?: Data): Data {
  return {
    ...base(),
    kind: "row",
    databaseId,
    cells: template ? { ...template.cells } : {},
    created: Date.now(),
    template: false,
  };
}
export function checked(db: Database) {
  const result = item.safeParse(db);
  if (!result.success) throw Error(result.error.issues[0].message);
  if (result.data.kind !== "database") throw Error("Invalid definition");
  for (const f of result.data.fields)
    if (!f.retired && f.type === "Formula")
      compile(f.expression, result.data.fields);
  return result.data;
}
export function display(fields: Field[], rows: RecordEntry[]) {
  const links = new Map(rows.map((e) => [e.local.id, e.value.title]));
  const formulas = new Map<string, ReturnType<typeof compile>>();
  for (const f of fields)
    if (f.type === "Formula" && !f.retired) {
      try {
        formulas.set(f.id, compile(f.expression, fields));
      } catch {
        /* Imported formulas may reference missing fields. */
      }
    }
  return (data: Data, f?: Field): string => {
    if (!f) return data.title;
    if (derived.includes(f.type)) {
      if (f.type !== "Formula") {
        const t = new Date(
          f.type === "Created date" ? data.created : data.updated,
        );
        return dateKey(t) + " " + t.toTimeString().slice(0, 8);
      }
      try {
        return formulas.get(f.id)?.(data.cells) ?? "#ERROR";
      } catch {
        return "#ERROR";
      }
    }
    const v = data.cells[f.id];
    if (v === undefined || v === "") return "";
    if (numeric.includes(f.type) && !validCell(f, v)) return "#ERROR";
    if (isLink(v)) return links.get(v.ref) ?? "Unavailable record";
    if (isFile(v)) return v.filename;
    if (Array.isArray(v)) return v.join(", ");
    if (typeof v === "boolean") return v ? "Yes" : "No";

    return v;
  };
}
export function shown(text: string, f: Field) {
  if (!text || text === "#ERROR") return text || "—";
  if (f.type === "Currency") return f.currency + " " + text;
  return (
    text +
    ((
      { Duration: " min", Progress: "%", Rating: " / 5" } as Record<
        string,
        string
      >
    )[f.type] ?? "")
  );
}
export function selectRows(
  rows: RecordEntry[],
  fields: Field[],
  v: SavedView,
  get: ReturnType<typeof display>,
) {
  const sort = fields.find((f) => f.id === v.sort);
  const needle = v.filter.trim().toLowerCase();
  const filter = fields.find((f) => f.id === v.filterBy);
  const filterFields = filter ? [filter] : fields;
  return rows
    .filter(
      ({ value: r }) =>
        !r.template &&
        (!needle ||
          (!filter && r.title.toLowerCase().includes(needle)) ||
          filterFields.some((f) => get(r, f).toLowerCase().includes(needle))),
    )
    .sort((a, b) => {
      const x = get(a.value, sort),
        y = get(b.value, sort);
      const diff =
        sort &&
        numeric.includes(sort.type) &&
        x &&
        y &&
        x !== "#ERROR" &&
        y !== "#ERROR"
          ? compare(x, y)
          : x.localeCompare(y, undefined, { numeric: true });
      return v.descending ? -diff : diff;
    });
}
