import { z } from "zod";

export const fieldTypes = [
  "Text",
  "Long text",
  "Rich text",
  "Number",
  "Currency",
  "Boolean",
  "Date",
  "Time",
  "Date and time",
  "Duration",
  "Single select",
  "Multiple select",
  "Status",
  "Progress",
  "Rating",
  "Counter",
  "URL",
  "Email",
  "Phone",
  "Attachment",
  "Relationship",
  "Formula",
  "Created date",
  "Modified date",
] as const;
export const layouts = [
  "Table",
  "List",
  "Gallery",
  "Kanban",
  "Calendar",
  "Timeline",
  "Chart",
] as const;
export const iconNames = [
  "Database",
  "Books",
  "Box",
  "People",
  "Map",
  "Heart",
  "Work",
  "List",
  "Star",
  "Home",
] as const;
export const numeric = [
  "Number",
  "Currency",
  "Duration",
  "Progress",
  "Counter",
  "Rating",
  "Formula",
];
export const dates = ["Date", "Date and time", "Created date", "Modified date"];
export const choices = ["Single select", "Multiple select", "Status"];
export const derived = ["Created date", "Modified date", "Formula"];
const id = z.uuid();
const label = z.string().trim().min(1).max(60);
const unique = (names: string[]) =>
  new Set(names.map((n) => n.toLowerCase())).size === names.length;
export const fieldSchema = z
  .strictObject({
    id,
    metric: label.optional(),
    name: label.regex(/^[^\[\]\r\n]+$/),
    type: z.enum(fieldTypes),
    required: z.boolean(),
    retired: z.boolean(),
    options: z
      .array(label)
      .max(50)
      .refine(unique, { message: "Option names must be unique." }),
    expression: z.string().max(240),
    target: id.nullable(),
    currency: z.enum(["INR", "USD", "EUR", "GBP"]),
  })
  .refine((f) => !choices.includes(f.type) || f.options.length > 0, {
    message: "Enter at least one option.",
  });
export const viewSchema = z.strictObject({
  id,
  name: label,
  layout: z.enum(layouts),
  filter: z.string().max(160),
  filterBy: id.nullable(),
  sort: id.nullable(),
  descending: z.boolean(),
  group: id.nullable(),
  date: id.nullable(),
  measure: id.nullable(),
  hidden: z.array(id).max(48),
  aggregate: z.enum(["Sum", "Average", "Minimum", "Maximum", "Count"]),
});
export const definition = {
  preset: label.optional(),
  fields: z
    .array(fieldSchema)
    .max(48)
    .refine(
      (fs) => unique(fs.map((f) => f.id)) && unique(fs.map((f) => f.name)),
      { message: "Field names and identifiers must be unique." },
    ),
  views: z
    .array(viewSchema)
    .min(1)
    .max(30)
    .refine((v) => unique(v.map((s) => s.id)) && unique(v.map((s) => s.name)), {
      message: "Choose a unique view name.",
    }),
  icon: z.enum(iconNames),
  pinned: z.boolean(),
};
export const maxFileBytes = 96 * 1024;
export const attachment = z.strictObject({
  filename: z.string().min(1).max(240),
  data: z
    .string()
    .min(4)
    .max((4 * maxFileBytes) / 3)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/)
    .refine((s) => s.length % 4 === 0),
});
const cell = z.union([
  z.string().max(40000),
  z.boolean(),
  z.array(label).max(50),
  z.strictObject({ ref: id }),
  attachment,
]);
export const rowFields = {
  databaseId: id,
  created: z.int().positive().max(8640000000000000),
  cells: z.record(id, cell).refine((v) => Object.keys(v).length <= 48),
  template: z.boolean(),
};
export type Field = z.infer<typeof fieldSchema>;
export type Cell = z.infer<typeof cell>;
export type Cells = Record<string, Cell>;
export type SavedView = z.infer<typeof viewSchema>;
export type Layout = SavedView["layout"];
export const isFile = (v: Cell | undefined): v is z.infer<typeof attachment> =>
  typeof v === "object" && "filename" in v;
export const isLink = (v: Cell | undefined): v is { ref: string } =>
  typeof v === "object" && "ref" in v;
const decimal = /^-?\d{1,16}(?:\.\d{1,8})?$/;
export function validCell(field: Field, v: Cell | undefined): boolean {
  if (v === undefined || v === "" || (Array.isArray(v) && !v.length))
    return !field.required;
  switch (field.type) {
    case "Attachment":
      return isFile(v);
    case "Relationship":
      return isLink(v);
    case "Boolean":
      return typeof v === "boolean";
    case "Multiple select":
      return (
        Array.isArray(v) &&
        unique(v) &&
        v.every((x) => field.options.includes(x))
      );
  }
  if (typeof v !== "string") return false;
  if (field.required && !v.trim()) return false;
  switch (field.type) {
    case "Number":
      return decimal.test(v);
    case "Currency":
      return /^-?\d{1,16}(?:\.\d{1,2})?$/.test(v);
    case "Counter":
      return /^-?\d{1,12}$/.test(v);
    case "Duration":
      return /^\d{1,8}$/.test(v);
    case "Rating":
      return /^[0-5]$/.test(v);
    case "Progress":
      return /^\d{1,3}$/.test(v) && Number(v) <= 100;
    case "Date":
      return z.iso.date().safeParse(v).success;
    case "Time":
      return z.iso.time({ precision: -1 }).safeParse(v).success;
    case "Date and time":
      return z.iso.datetime({ local: true, precision: -1 }).safeParse(v)
        .success;
    case "Status":
    case "Single select":
      return field.options.includes(v);
    case "URL":
      return z.url({ protocol: /^https?$/ }).safeParse(v).success;
    case "Email":
      return z.email().safeParse(v).success;
    case "Phone":
      return /^[+\d(][\d ()#.+-]{2,39}$/.test(v);
    case "Text":
      return v.length <= 500;
    case "Long text":
    case "Rich text":
      return v.length <= 40000;
    default:
      return false;
  }
}
export function validateCells(fields: Field[], cells: Cells) {
  let fileChars = 0;
  for (const f of fields) {
    const v = cells[f.id];
    if (isFile(v)) fileChars += v.data.length;
    if (!f.retired && !derived.includes(f.type) && !validCell(f, v))
      throw Error("Check the value for “" + f.name + "”.");
  }
  if (fileChars > (4 * maxFileBytes) / 3)
    throw Error("Attachments must total at most 96 KiB per record.");
}
export const sections = [
  "home",
  "inbox",
  "task",
  "planner",
  "note",
  "journal",
  "database",
  "finance",
  "body",
  "activity",
  "rule",
  "insights",
  "deen",
  "career",
  "life",
  "reminders",
  "archive",
  "settings",
] as const;
const section = z.enum(sections);
export const noticePrefs = z.strictObject({
  start: z.iso.time({ precision: -1 }),
  end: z.iso.time({ precision: -1 }),
  previews: z.boolean(),
  silent: z.boolean(),
  muted: z.array(z.string().max(40)).max(40),
});
export const defaultNotices = {
  start: "00:00",
  end: "00:00",
  previews: false,
  silent: false,
  muted: [],
};
export const navigation = z.strictObject({
  notices: noticePrefs.default(defaultNotices),
  searches: z.array(z.string().max(160)).max(20).default([]),
  recent: z.array(z.string().max(160)).max(8).default([]),
  currency: z
    .enum(["INR", "USD", "EUR", "GBP", "AUD", "CAD", "AED", "SAR"])
    .default("INR"),
  order: z
    .array(section)
    .refine(unique)
    .transform((keys) => [
      ...keys,
      ...sections.filter((k) => !keys.includes(k)),
    ]),
  hidden: z.array(section).refine((keys) => !keys.includes("settings")),
  names: z.partialRecord(section, label.max(24)),
  landing: section,
  mobile: z
    .array(z.union([section, z.literal("more")]))
    .length(4)
    .refine(unique),
});
export type Navigation = z.infer<typeof navigation>;
