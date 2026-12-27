import { z } from "zod";
export const activityFields = {
  origin: z.enum(["Assistant", "Automation"]),
  targets: z.array(z.uuid()).max(50),
};
export const intent = z.strictObject({
  action: z.enum([
    "task.create",
    "note.create",
    "journal.create",
    "finance.expense",
    "body.workout",
    "task.complete",
    "task.move",
    "task.delete",
    "habit.log",
    "note.delete",
  ]),
  title: z.string().trim().min(1).max(160),
  date: z.iso.date().optional(),
  alarm: z.int().positive().optional(),
  amount: z.string().max(24).optional(),
  reps: z.int().positive().max(100000).optional(),
});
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
