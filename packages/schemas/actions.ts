import { z } from "zod";
export const activityFields = {
  origin: z.enum(["Assistant", "Automation"]),
  targets: z.array(z.uuid()).max(50),
};
const title = z.string().trim().min(1).max(160);
const content = z.string().trim().min(1).max(4000);
const alarm = z.int().positive().optional();
export const intent = z.union([
  z.strictObject({
    action: z.literal("task.create"),
    title,
    date: z.iso.date().optional(),
    alarm,
  }),
  z.strictObject({
    action: z.literal("task.move"),
    title,
    date: z.iso.date(),
    alarm,
  }),
  z.strictObject({
    action: z.literal("finance.expense"),
    title,
    amount: z
      .string()
      .max(24)
      .regex(/^\d+(?:\.\d{1,2})?$/),
  }),
  z.strictObject({
    action: z.literal("body.workout"),
    title,
    reps: z.int().positive().max(100000).optional(),
  }),
  z.strictObject({
    action: z.enum(["note.create", "journal.create"]),
    title,
    content: content.optional(),
  }),
  z.strictObject({
    action: z.enum(["note.update", "note.append"]),
    title,
    content,
  }),
  z.strictObject({
    action: z.literal("note.rename"),
    title,
    replacement: title,
  }),
  z.strictObject({
    action: z.literal("task.rename"),
    title,
    replacement: title,
  }),
  z.strictObject({
    action: z.enum([
      "task.complete",
      "task.reopen",
      "task.delete",
      "habit.log",
      "note.delete",
      "note.read",
      "task.read",
    ]),
    title,
  }),
]);
export type Intent = z.infer<typeof intent>;
export const triggers = [
  "Task completed",
  "Task overdue",
  "Expense created",
  "Budget threshold",
  "Habit completed",
  "Workout completed",
  "Journal entry",
  "Goal achieved",
  "Postponed task",
  "Date",
  "Daily",
  "Weekly",
  "Monthly",
] as const;
export const effects = [
  "Create task",
  "Create reminder",
  "Create note",
  "Weekly review",
  "Journal prompt",
  "Notify",
  "Add tag",
  "Archive task",
  "Move task",
  "Log habit",
] as const;
export const ruleFields = {
  trigger: z.enum(triggers),
  effect: z.enum(effects),
  enabled: z.boolean(),
  since: z.int().positive(),
  key: z.uuid(),
  contains: z.string().max(100),
  category: z.string().max(80),
  priority: z.enum(["Any", "High", "Normal", "Low"]),
  threshold: z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/),
  date: z.iso.date(),
  time: z.iso.time({ precision: -1 }),
  target: z.uuid().nullable(),
  content: z.string().trim().min(1).max(160),
};
