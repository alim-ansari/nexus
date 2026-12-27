import { activityFields, ruleFields } from "./actions.ts";
import { financeFields, remapFinance } from "./finance.ts";
import { definition, rowFields, isLink } from "./collections.ts";
import { z } from "zod";
const base64 = z
  .string()
  .regex(/^[A-Za-z0-9+/]+={0,2}$/)
  .refine((s) => s.length % 4 === 0);
const box = z.strictObject({
  nonce: base64.length(16),
  ciphertext: z.string().min(24).max(400000).pipe(base64),
});
const wrap = box.extend({ ciphertext: base64.length(64) });
export const vault = z.strictObject({
  id: z.uuid(),
  version: z.literal(1),
  salt: base64.length(24),
  password: wrap,
  recovery: wrap,
});
export const credentials = z.strictObject({
  email: z.email().max(254).toLowerCase(),
  password: z.string().min(12).max(128),
});
export const registration = credentials.extend({
  vault,
  invitation: z.string().max(128).optional(),
});
export const account = z.strictObject({ email: z.email(), vault });
export const op = box.extend({
  version: z.literal(1),
  id: z.uuid(),
  device: z.uuid(),
  operation: z.uuid(),
  revision: z.int().positive(),
});
export const change = op.extend({ cursor: z.int().positive() });
export const page = z.array(change).max(25);
export const legacyNote = z.strictObject({
  title: z.string().trim().min(1).max(160),
  body: z.string().max(40000),
  updated: z.int().positive(),
});
export const passwordChange = z.strictObject({
  code: z
    .string()
    .regex(/^\d{6}$/)
    .optional(),
  current: credentials.shape.password,
  next: credentials.shape.password,
});
export const query = z.strictObject({
  after: z.coerce.number().int().nonnegative(),
});
export type Account = z.infer<typeof account>;
export type Vault = z.infer<typeof vault>;
export type Operation = z.infer<typeof op>;

const timestamp = z.int().positive().max(8640000000000000);
const common = legacyNote.extend({
  automated: z.boolean().optional(),
  extraReminders: z.array(timestamp).max(8).optional(),
  schema: z.literal(2),
  updated: timestamp,
  tags: z.array(z.string().trim().min(1).max(40)).max(20),
  remindAt: timestamp.nullable(),
  archived: z.boolean(),
});
const task = common.extend({
  postponed: z.int().nonnegative().optional(),
  kind: z.literal("task"),
  due: z.iso.date().nullable(),
  priority: z.enum(["High", "Normal", "Low"]),
  repeat: z.enum(["Never", "Daily", "Weekly", "Monthly"]),
  completed: timestamp.nullable(),
  history: z.array(timestamp).max(5000),
  projectId: z.uuid().nullable().optional(),
  minutes: z.int().min(1).max(1440).optional(),
});

const link = z.uuid().nullable();
const date = z.iso.date();
const count = z.number().nonnegative().max(1e9);
const unit = z.string().trim().min(1).max(32);
const days = z.array(z.int().min(0).max(6)).min(1).max(7);
const milestones = z
  .array(
    z.strictObject({
      name: z.string().trim().min(1).max(160),
      done: z.boolean(),
    }),
  )
  .max(100);
const event = common.extend({
  kind: z.literal("event"),
  start: timestamp,
  end: timestamp,
  allDay: z.boolean(),
  zone: z
    .string()
    .max(80)
    .refine((t) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: t });
        return true;
      } catch {
        return false;
      }
    }),
  calendar: z.string().trim().min(1).max(40),
  repeat: z.enum(["Never", "Daily", "Weekly", "Monthly"]),
  until: date.nullable(),
  taskId: link,
});
const project = common.extend({
  kind: z.literal("project"),
  due: date.nullable(),
  goalId: link,
  milestones,
  resources: z.string().max(4000),
});
const goal = common.extend({
  kind: z.literal("goal"),
  due: date.nullable(),
  review: date.nullable(),
  target: count.positive(),
  unit,
  progress: count,
  milestones,
  log: z.array(z.strictObject({ at: timestamp, value: count })).max(2000),
});
const habit = common.extend({
  kind: z.literal("habit"),
  days,
  startDay: date,
  goalId: link,
  target: count,
  unit,
  reduce: z.boolean(),
  log: z.record(date, z.union([count, z.string().trim().min(1).max(80)])),
});
const routine = common.extend({
  kind: z.literal("routine"),
  days,
  habitIds: z
    .array(z.uuid())
    .min(1)
    .max(100)
    .refine((ids) => new Set(ids).size === ids.length),
});
const focus = common.extend({
  kind: z.literal("focus"),
  mode: z.enum(["Pomodoro", "Stopwatch", "Countdown", "Deep work", "Break"]),
  started: timestamp,
  runningSince: timestamp.nullable(),
  elapsed: z.int().nonnegative(),
  finished: timestamp.nullable(),
  minutes: z.int().min(1).max(1440),
  taskId: link,
  projectId: link,
  distractions: z.int().nonnegative(),
});
const short = z.string().max(160);
const revision = z.strictObject({
  at: timestamp,
  title: short,
  body: z.string().max(40000),
});
const writing = common.extend({
  folder: short.optional(),
  parentId: link.optional(),
  related: z.array(z.uuid()).max(100).optional(),
  favorite: z.boolean().optional(),
  template: z.boolean().optional(),
  versions: z.array(revision).max(10).optional(),
});
const journal = writing.extend({
  kind: z.literal("journal"),
  date,
  mood: z.string().max(50),
  prompt: z.string().max(500),
  privateBox: box
    .extend({ salt: base64.length(24), version: z.literal(1) })
    .optional(),
});
const session = z.strictObject({
  date,
  minutes: z.int().positive().max(1440),
  notes: z.string().max(1000),
});
const course = common.extend({
  kind: z.literal("course"),
  subject: short,
  lessons: z
    .array(z.strictObject({ title: short.min(1), done: z.boolean() }))
    .max(300),
  review: date.nullable(),
  deadline: date.nullable(),
  sessions: z.array(session).max(1500),
});
const flashcard = common.extend({
  kind: z.literal("flashcard"),
  courseId: link,
  deck: short.min(1),
  due: date,
  interval: z.int().min(0).max(3650),
  reviews: z
    .array(
      z.strictObject({
        at: timestamp,
        grade: z.enum(["Again", "Hard", "Good", "Easy"]),
      }),
    )
    .max(3000),
});
const pageCount = z.int().nonnegative().max(1000000);
const book = common.extend({
  kind: z.literal("book"),
  author: short,
  pages: pageCount,
  page: pageCount,
  status: z.enum(["Reading list", "Reading", "Completed"]),
  rating: z.int().min(0).max(5),
  sessions: z.array(session.extend({ page: pageCount })).max(1500),
  highlights: z.string().max(12000),
  lessons: z.string().max(12000),
});
export const item = z
  .discriminatedUnion("kind", [
    common.extend({
      kind: z.literal("rule"),
      ...ruleFields,
      runner: z.uuid().nullable(),
    }),
    common.extend({ kind: z.literal("activity"), ...activityFields }),
    common.extend({
      kind: z.literal("finance"),
      ...financeFields,
      body: z.string().max(2000),
      archived: z.literal(false),
      remindAt: z.null(),
    }),
    common.extend({ kind: z.literal("database"), ...definition }),
    common.extend({ kind: z.literal("row"), ...rowFields }),
    writing.extend({ kind: z.literal("note") }),
    writing.extend({ kind: z.literal("article") }),
    writing.extend({ kind: z.literal("idea") }),
    writing.extend({ kind: z.literal("principle") }),
    journal,
    course,
    flashcard,
    book,
    common.extend({ kind: z.literal("inbox") }),
    task,
    event,
    project,
    goal,
    habit,
    routine,
    focus,
  ])
  .refine((v) => v.kind !== "book" || !v.pages || v.page <= v.pages, {
    message: "Current page cannot exceed total pages.",
  })
  .refine((v) => v.kind !== "flashcard" || !!v.body.trim(), {
    message: "Enter an answer on the back of the card.",
  })
  .refine(
    (v) =>
      v.kind !== "event" ||
      (v.end > v.start && v.end - v.start <= 366 * 86400000),
    { message: "End must be after start and within one year." },
  )
  .refine((v) => v.kind !== "event" || v.repeat === "Never" || !!v.until, {
    message: "Choose the last repeat date.",
  })
  .refine((v) => v.kind !== "habit" || v.reduce || v.target > 0, {
    message: "Choose a positive habit target.",
  })
  .refine((v) => v.kind !== "focus" || !v.finished || !v.runningSince, {
    message: "Finished sessions cannot run.",
  })
  .refine((v) => v.kind !== "task" || v.repeat === "Never" || v.due !== null, {
    message: "Choose a due date for repeating tasks.",
  });
export type Item = z.infer<typeof item>;
export type Task = Extract<Item, { kind: "task" }>;
export const migrateNote = legacyNote.transform((value): Item => ({
  ...value,
  kind: "note",
  schema: 2,
  tags: [],
  remindAt: null,
  archived: false,
}));
export const payload = z.union([item, migrateNote]).nullable();
export const archive = z.strictObject({
  format: z.enum(["nexus-notes-1", "nexus-workspace-2", "nexus-workspace-3"]),
  vault,
  nonce: base64.length(16),
  ciphertext: base64,
});
export const items = z.array(item);
export const oldNotes = z.array(migrateNote);

export type RecordOf<K extends Item["kind"]> = Extract<Item, { kind: K }>;
export const linkedItems = z
  .array(z.strictObject({ id: z.uuid(), value: item }))
  .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length);
export type LinkedItem = { id: string; value: Item };
// Restored references must never point at pre-existing records in the destination.
export function copyGraph(rows: LinkedItem[]): LinkedItem[] {
  const ids = new Map<string, string>();
  const remap = (id: string) => {
    let fresh = ids.get(id);
    if (!fresh) {
      fresh = crypto.randomUUID();
      ids.set(id, fresh);
    }
    return fresh;
  };
  return rows.map(({ id, value }) => {
    const v = { ...value };
    if (v.kind === "rule") {
      v.enabled = false;
      v.runner = null;
      v.key = crypto.randomUUID();
      if (v.target) v.target = remap(v.target);
    }
    if (v.kind === "activity") v.targets = v.targets.map(remap);
    if (v.kind === "finance") v.detail = remapFinance(v.detail, remap);
    if (v.kind === "database")
      v.fields = v.fields.map((f) =>
        f.target ? { ...f, target: remap(f.target) } : f,
      );
    if (v.kind === "row") {
      v.databaseId = remap(v.databaseId);
      v.cells = Object.fromEntries(
        Object.entries(v.cells).map(([id, cell]) => [
          id,
          isLink(cell) ? { ref: remap(cell.ref) } : cell,
        ]),
      );
    }
    if ("projectId" in v && v.projectId) v.projectId = remap(v.projectId);
    if ("taskId" in v && v.taskId) v.taskId = remap(v.taskId);
    if ("goalId" in v && v.goalId) v.goalId = remap(v.goalId);
    if ("parentId" in v && v.parentId) v.parentId = remap(v.parentId);
    if ("related" in v && v.related) v.related = v.related.map(remap);
    if (v.kind === "flashcard" && v.courseId) v.courseId = remap(v.courseId);
    if (v.kind === "routine") v.habitIds = v.habitIds.map(remap);
    return { id: remap(id), value: v };
  });
}

export type DocumentKind =
  "note" | "article" | "journal" | "idea" | "principle";
export type Writing = RecordOf<DocumentKind>;
export function isWriting(value: Item): value is Writing {
  return ["note", "article", "journal", "idea", "principle"].includes(
    value.kind,
  );
}

const code = z.string().regex(/^\d{6}$/);
export const signIn = credentials.extend({ code: code.optional() });
export const verifyAccount = z.strictObject({
  password: credentials.shape.password,
  code: code.optional(),
});
export const factorUpdate = verifyAccount.extend({
  code,
  secret: z
    .string()
    .regex(/^[A-Z2-7]{32}$/)
    .optional(),
});
export const vaultUpdate = verifyAccount.extend({
  vault,
  previous: z.string().length(24),
});
export const profileUpdate = verifyAccount.extend({
  email: credentials.shape.email,
});
export const revokeSession = z.strictObject({
  id: z.union([z.literal("all"), z.string().regex(/^[0-9a-f]{24}$/)]),
});
export const devices = z.strictObject({
  factor: z.boolean(),
  sessions: z.array(
    z.strictObject({
      id: z.string(),
      current: z.boolean(),
      expires: z.string(),
      browser: z.string(),
    }),
  ),
});
