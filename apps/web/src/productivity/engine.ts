import {
  mind,
  mindDefaults,
  mindLabels,
  knowledgeText,
  isMind,
} from "../mind/engine";
import { defaults, plans, planLabels, type Plan } from "../planning/engine";
import { addDays, addMonths, format, parseISO } from "date-fns";
import type { Item, Task } from "../../../../packages/schemas";
import type { Entry } from "../store";
export type Kind = Exclude<
  Item["kind"],
  "database" | "row" | "finance" | "activity" | "rule"
>;
export type CaptureKind = "task" | "inbox" | "note";
export type View =
  | Plan
  | "body"
  | "insights"
  | "career"
  | "life"
  | "deen"
  | Item["kind"]
  | "home"
  | "settings"
  | "reminders"
  | "conflicts"
  | "archive";
export const names: Record<View, string> = {
  ...plans,
  ...mind,
  database: "Databases",
  finance: "Wealth",
  activity: "Assistant",
  rule: "Automations",
  insights: "Insights",
  body: "Body",
  career: "Career",
  life: "Life",
  deen: "Deen",
  row: "Records",
  home: "Home",
  task: "Tasks",
  note: "Private notes",
  inbox: "Inbox",
  settings: "Settings",
  reminders: "Reminders",
  conflicts: "Conflicts",
  archive: "Archive",
};
export const labels = {
  ...planLabels,
  ...mindLabels,
  database: "database",
  finance: "financial record",
  activity: "activity",
  rule: "automation",
  row: "record",
  task: "task",
  note: "note",
  inbox: "inbox item",
};
export const groups = [
  "Open",
  "Today",
  "Tomorrow",
  "Upcoming",
  "Overdue",
  "Unscheduled",
  "Completed",
] as const;
export type Group = (typeof groups)[number];
export const day = (d: number | Date) => format(d, "yyyy-MM-dd");
export const localTime = (ms: number | Date) =>
  format(ms, "yyyy-MM-dd'T'HH:mm");
export const when = (ms: number) => format(ms, "MMM d, yyyy · h:mm a");
export function create(
  kind: Kind,
  title = "",
  now = Date.now(),
): Exclude<Item, { kind: "finance" }> {
  const base = {
    schema: 2 as const,
    title,
    body: "",
    updated: now,
    tags: [],
    archived: false,
    remindAt: null,
  };
  if (kind === "task")
    return {
      ...base,
      kind,
      priority: "Normal",
      repeat: "Never",
      history: [],
      completed: null,
      due: null,
    };
  if (kind === "inbox" || kind === "note") return { ...base, kind };
  if (isMind(kind)) return { ...base, ...mindDefaults(kind, now) };
  return { ...base, ...defaults(kind, now) };
}
export function convert(value: Item, kind: Item["kind"]): Item {
  if (
    kind === "finance" ||
    kind === "activity" ||
    kind === "rule" ||
    kind === "row" ||
    kind === "database" ||
    value.kind === kind
  )
    return value;
  const { body, tags, remindAt, title, archived } = value;
  return { ...create(kind, title), body, tags, remindAt, archived };
}
export function toggle(task: Task, now: number): Task {
  if (task.completed) return { ...task, completed: null, updated: now };
  const history = [...task.history, now];
  if (task.repeat === "Never" || !task.due)
    return { ...task, completed: now, updated: now, history };
  const advance = (d: Date) =>
    task.repeat === "Monthly"
      ? addMonths(d, 1)
      : addDays(d, task.repeat === "Daily" ? 1 : 7);
  return {
    ...task,
    updated: now,
    history,
    extraReminders: task.extraReminders?.map((ms) =>
      advance(new Date(ms)).getTime(),
    ),
    due: day(advance(parseISO(task.due))),
    remindAt: task.remindAt ? advance(new Date(task.remindAt)).getTime() : null,
  };
}
export function includesTask(t: Task, group: Group, now: number) {
  if (group === "Completed") return !!t.completed;
  if (t.completed) return false;
  if (group === "Open") return true;
  if (!t.due) return group === "Unscheduled";
  const today = day(now);
  return group === "Today"
    ? t.due === today
    : group === "Tomorrow"
      ? t.due === day(addDays(now, 1))
      : group === "Upcoming"
        ? t.due > today
        : group === "Overdue"
          ? t.due < today
          : false;
}
export function scheduled(v: Item) {
  return (
    !v.archived && !(v.kind === "task" && v.completed) && v.remindAt !== null
  );
}
export function reminders(entries: Entry[]) {
  return entries
    .filter((e) => !e.remote && e.value && scheduled(e.value))
    .sort((a, b) => a.value!.remindAt! - b.value!.remindAt!);
}
export function tasks(entries: Entry[], group: Group, now: number) {
  const rank = { High: 0, Normal: 1, Low: 2 };
  return entries
    .filter(
      (e) =>
        !e.remote &&
        e.value?.kind === "task" &&
        !e.value.archived &&
        includesTask(e.value, group, now),
    )
    .sort((a, b) => {
      const x = a.value as Task,
        y = b.value as Task;
      return group === "Completed"
        ? y.completed! - x.completed!
        : (x.due ?? "z").localeCompare(y.due ?? "z") ||
            rank[x.priority] - rank[y.priority];
    });
}
export function matches(
  e: Entry,
  query: string,
  scope: Item["kind"] | "all" = "all",
) {
  const words = query.toLowerCase().trim().split(/\s+/);
  return [e.value, e.other].some((v) => {
    if (!v || (scope !== "all" && scope !== v.kind)) return false;
    const tags = v.tags.map((t) => t.toLowerCase());
    const text = [
      v.title,
      v.body,
      ...tags,
      ...knowledgeText(v),
      ...(v.kind === "finance"
        ? [
            v.currency,
            v.detail.type,
            ...(v.detail.type === "Transaction"
              ? [
                  v.detail.post.category,
                  v.detail.post.flow,
                  v.detail.post.amount,
                  ...v.detail.post.splits.map((s) => s.category),
                ]
              : []),
          ]
        : []),
      ...(v.kind === "database"
        ? v.fields.filter((f) => !f.retired).map((f) => f.name)
        : v.kind === "row"
          ? Object.values(v.cells).map((c) =>
              typeof c !== "object"
                ? String(c)
                : Array.isArray(c)
                  ? c.join(" ")
                  : "filename" in c
                    ? c.filename
                    : "",
            )
          : []),
      v.kind,
      "due" in v ? v.due : "",
      v.kind === "event" ? [v.calendar, day(v.start)].join(" ") : "",
      "milestones" in v ? v.milestones.map((m) => m.name).join(" ") : "",
    ]
      .join(" ")
      .toLowerCase();
    return words.every((w) =>
      w.startsWith("#") ? tags.includes(w.slice(1)) : text.includes(w),
    );
  });
}
export function details(v: Item) {
  const lines = [names[v.kind]];
  if (v.kind === "task") {
    if (v.completed) lines.push("Completed " + when(v.completed));
    if (v.due) lines.push("Due " + v.due);
    lines.push(v.priority + " priority");
    if (v.repeat !== "Never") lines.push(v.repeat);
  }
  if (v.remindAt) lines.push("Reminder " + when(v.remindAt));
  if (v.archived) lines.push("Archived");
  return lines.concat(v.tags.map((tag) => "#" + tag)).join(" · ");
}
