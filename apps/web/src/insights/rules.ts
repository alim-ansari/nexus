import { addDays, format, parseISO } from "date-fns";
import { item, type RecordOf } from "../../../../packages/schemas";
import { minor, type Currency } from "../../../../packages/schemas/finance";
import { active, dateKey, success } from "../planning/engine";
import { budgetStatus, ledger, posted, stableId } from "../finance/engine";
import { activity } from "../assistant/commands";
import { create } from "../productivity/engine";
import { stats, brief } from "./stats";
import type { Entry, PendingChange } from "../store";
export type Rule = RecordOf<"rule">;
export function blankRule(): Rule {
  return {
    kind: "rule",
    schema: 2,
    title: "",
    body: "",
    archived: false,
    tags: [],
    remindAt: null,
    updated: Date.now(),
    trigger: "Task completed",
    effect: "Create task",
    date: dateKey(Date.now()),
    time: "09:00",
    key: crypto.randomUUID(),
    runner: null,
    enabled: false,
    since: Date.now(),
    target: null,
    content: "",
    threshold: "0",
    category: "",
    contains: "",
    priority: "Any",
  };
}
export function eligible(
  r: Rule,
  items: Entry[],
  now: number,
  currency: Currency,
) {
  const today = dateKey(now),
    date = new Date(now),
    selected = parseISO(r.date);
  const lines = ledger(items, currency),
    posts = posted(lines);
  const workouts = new Set(
    active(items, "database")
      .filter(
        (e) =>
          e.value.preset === "body/Workouts" || e.value.preset === "body/Yoga",
      )
      .map((e) => e.local.id),
  );
  const matches: { event: string; source?: Entry }[] = [];
  if (["Date", "Daily", "Weekly", "Monthly"].includes(r.trigger)) {
    if (
      r.date <= today &&
      format(date, "HH:mm") >= r.time &&
      (r.trigger === "Daily" ||
        (r.trigger === "Date" && r.date === today) ||
        (r.trigger === "Weekly" && date.getDay() === selected.getDay()) ||
        (r.trigger === "Monthly" && date.getDate() === selected.getDate()))
    )
      matches.push({ event: today });
    return matches;
  }
  for (const e of items) {
    const v = e.value;
    if (
      !v ||
      v.archived ||
      e.remote ||
      v.automated ||
      !v.title.toLowerCase().includes(r.contains.toLowerCase())
    )
      continue;
    if (v.kind === "task" && r.priority !== "Any" && v.priority !== r.priority)
      continue;
    const id = e.local.id;
    const hit = (key: string | number) =>
      matches.push({ event: id + "/" + key, source: e });
    switch (r.trigger) {
      case "Task completed":
        if (v.kind === "task" && (v.history.at(-1) ?? 0) >= r.since)
          hit(v.history.at(-1)!);
        break;
      case "Task overdue":
        if (v.kind === "task" && !v.completed && v.due && v.due < today)
          hit(v.due);
        break;
      case "Postponed task":
        if (
          v.kind === "task" &&
          !v.completed &&
          v.updated >= r.since &&
          (v.postponed ?? 0) >= Math.max(1, Number(r.threshold))
        )
          hit(v.postponed!);
        break;
      case "Expense created":
        if (
          v.kind === "finance" &&
          v.currency === currency &&
          v.detail.type === "Transaction" &&
          (v.detail.history[0]?.updated ?? v.updated) >= r.since
        ) {
          const p = v.detail.post;
          if (
            !p.voided &&
            p.flow === "Expense" &&
            p.date <= today &&
            (!r.category || r.category === p.category) &&
            minor(p.amount) > minor(r.threshold)
          )
            hit("expense");
        }
        break;
      case "Budget threshold":
        if (
          v.kind === "finance" &&
          v.currency === currency &&
          v.detail.type === "Budget" &&
          !v.detail.closed &&
          today >= v.detail.start &&
          (!r.category || r.category === v.detail.category)
        ) {
          const b = budgetStatus(v.detail, posts, today);
          if (b.used * 10000n >= b.available * minor(r.threshold)) hit(b.start);
        }
        break;
      case "Habit completed":
        if (v.kind === "habit" && v.updated >= r.since && success(v, today))
          hit(today);
        break;
      case "Workout completed":
        if (
          v.kind === "row" &&
          !v.template &&
          workouts.has(v.databaseId) &&
          v.created >= r.since
        )
          hit("workout");
        break;
      case "Journal entry":
        if (v.kind === "journal" && v.updated >= r.since && !v.privateBox)
          hit("journal");
        break;
      case "Goal achieved":
        if (v.kind === "goal" && v.updated >= r.since && v.progress >= v.target)
          hit("goal");
        break;
    }
  }
  return matches;
}
export async function prepare(
  r: Rule,
  items: Entry[],
  now: number,
  currency: Currency,
) {
  const seen = new Set(items.map((e) => e.local.id));
  const events = eligible(r, items, now, currency);
  for (const event of events) {
    const key = r.key + "/" + event.event;
    const logId = await stableId("automation", key);
    if (seen.has(logId)) continue;
    const source = event.source;
    const changes: PendingChange[] = [];
    const today = dateKey(now);
    const summary =
      r.title +
      " · " +
      r.effect +
      " · " +
      r.content +
      (source ? " · " + source.value!.title : "");
    if (r.effect === "Log habit") {
      const h = active(items, "habit").find((e) => e.local.id === r.target);
      if (!h) throw Error("Choose a current habit for " + r.title);
      if (h.value.log[today] !== undefined) continue;
      changes.push({
        id: h.local.id,
        before: h,
        value: {
          ...h.value,
          updated: now,
          log: { ...h.value.log, [today]: h.value.target },
        },
      });
    } else if (["Add tag", "Move task", "Archive task"].includes(r.effect)) {
      if (source?.value?.kind !== "task")
        throw Error("This action requires a task trigger.");
      const task = source.value;
      const patch =
        r.effect === "Move task"
          ? { due: dateKey(addDays(now, 1)) }
          : r.effect === "Archive task"
            ? { archived: true }
            : { tags: [...new Set([...task.tags, r.content])] };
      changes.push({
        id: source.local.id,
        before: source,
        value: { ...task, ...patch, updated: now },
      });
    } else {
      const v = create(
        r.effect === "Journal prompt"
          ? "journal"
          : r.effect === "Weekly review" || r.effect === "Create note"
            ? "note"
            : r.effect === "Notify"
              ? "inbox"
              : "task",
        r.content,
        now,
      );
      if (r.effect === "Weekly review")
        v.body = brief(
          stats(items, dateKey(addDays(now, -6)), today, currency),
        );
      if (r.effect === "Create reminder" || r.effect === "Notify")
        v.remindAt = r.effect === "Notify" ? now : now + 3600000;
      if (v.kind === "journal") v.prompt = r.content;
      changes.push({ id: await stableId("output", key), value: v });
    }
    for (const c of changes)
      c.value = item.parse({ ...c.value, automated: true });
    return { changes, log: activity("Automation", summary, changes, logId) };
  }
}
