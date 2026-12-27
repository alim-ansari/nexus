import { validateCells } from "../../../../packages/schemas/collections";
import { parse } from "chrono-node/en";
import { addDays } from "date-fns";
import { item, type Item, type LinkedItem } from "../../../../packages/schemas";
import { intent, type Intent } from "../../../../packages/schemas/actions";
import { type Currency } from "../../../../packages/schemas/finance";
import { create, day, matches, toggle, when } from "../productivity/engine";
import { active, habitStats } from "../planning/engine";
import {
  blank,
  ledger,
  validated,
  totals,
  label,
  posted,
} from "../finance/engine";
import { build, body, metric, prefill } from "../life/catalog";
import { record } from "../databases/engine";
import type { Entry, PendingChange } from "../store";
export function activity(
  origin: "Assistant" | "Automation",
  body: string,
  changes: PendingChange[],
  id: string = crypto.randomUUID(),
): LinkedItem {
  return {
    id,
    value: {
      schema: 2,
      kind: "activity",
      origin,
      title: origin + " · " + when(Date.now()),
      body,
      tags: [],
      updated: Date.now(),
      archived: false,
      remindAt: null,
      targets: changes.map((x) => x.id),
    },
  };
}
export function split(text: string) {
  return text
    .trim()
    .split(
      /\n+|;\s*|(?:,\s*(?:and\s+)?|\s+and\s+)(?=(?:i\s+)?(?:add|create|note:|task:|journal:|remind|spent|completed|log|move|delete|complete)\b)/i,
    )
    .map((s) => s.trim().replace(/[.?]$/, ""))
    .filter(Boolean);
}
export function interpret(text: string, now: Date): Intent | undefined {
  const s = text.replace(/^I\s+/i, "").trim();
  const simple =
    /^(?:create (?:a )?|add |write )?(task|note|journal)(?: entry)?(?: to)?[: ]+(.+)$/i.exec(
      s,
    );
  if (simple && simple[1].toLowerCase() !== "task")
    return intent.parse({
      action: simple[1].toLowerCase() + ".create",
      title: simple[2],
    });
  const expense =
    /^(?:spent|expense:?|add|log expense)\s*(?:₹|INR|USD|\$)?\s*(\d+(?:\.\d{1,2})?)\s+(?:(?:on|for|as a|as an) )?(.+?)(?: expense)?$/i.exec(
      s,
    );
  if (expense)
    return intent.parse({
      action: "finance.expense",
      amount: expense[1],
      title: expense[2],
    });
  const workout =
    /^(?:completed|log workout:?|workout:?)\s+(?:(\d+)\s+)?(.+)$/i.exec(s);
  if (workout)
    return intent.parse({
      action: "body.workout",
      title: workout[2].replace(/^my workout$/i, "Workout"),
      reps: workout[1] ? Number(workout[1]) : undefined,
    });
  const op =
    /^(complete task|delete task|delete note|log habit|move|reschedule)[: ]+(.+)$/i.exec(
      s,
    );
  const reminder = /^remind me (?:to )?(.+)/i.exec(s);
  if (!op && !simple && !reminder) return;
  const arg = op?.[2] ?? simple?.[2] ?? reminder![1];
  const name = op?.[1].toLowerCase();
  const moving = name === "move" || name === "reschedule";
  const result = parse(arg, now, { forwardDate: true })[0];
  if (reminder && (!result || !result.start.isCertain("hour")))
    throw Error("Specify a reminder date and time.");
  if (moving && !result) throw Error("Specify the new date.");
  const action = moving
    ? "task.move"
    : name === "complete task"
      ? "task.complete"
      : name === "delete task"
        ? "task.delete"
        : name === "delete note"
          ? "note.delete"
          : name === "log habit"
            ? "habit.log"
            : "task.create";
  const title =
    result && (moving || !op)
      ? arg
          .replace(result.text, "")
          .replace(/\s+(?:to|on|at)$/i, "")
          .trim()
      : arg;
  return intent.parse({
    action,
    title,
    date: result ? day(result.date()) : undefined,
    alarm: reminder ? result!.date().getTime() : undefined,
  });
}
export type Review = {
  changes: PendingChange[];
  messages: string[];
  sources: Entry[];
  blocked: boolean;
};
export function review(
  text: string,
  items: Entry[],
  currency: Currency,
  account: string,
  now = new Date(),
): Review {
  const changes: PendingChange[] = [],
    messages: string[] = [],
    sources: Entry[] = [];
  let blocked = false;
  const today = day(now);
  const lines = ledger(items, currency);
  const workouts = active(items, "database").find(
    (d) => d.value.preset === "body/Workouts",
  );
  const db = workouts?.value ?? build("body", body[0]),
    dbId = workouts?.local.id ?? crypto.randomUUID();
  function add(
    value: Item | null,
    before?: Entry,
    id = before?.local.id ?? crypto.randomUUID(),
  ) {
    if (changes.some((x) => x.id === id))
      throw Error("One change per record per command.");
    changes.push({ id, value: item.nullable().parse(value), before });
  }
  function retrieve(q: string) {
    const tasks = active(items, "task").filter((e) => !e.value.completed);
    if (/spend|spent|expenses/i.test(q)) {
      const t = totals(
        posted(lines).filter(
          (p) => p.date <= today && p.date.startsWith(today.slice(0, 7)),
        ),
      );
      messages.push(
        "Recorded expenses this month · " + label(t.expense, currency),
      );
      return;
    }
    if (/summari[sz]e|last (seven|7) days/i.test(q)) {
      const recent = items.filter(
        (e) =>
          !e.remote &&
          e.value &&
          !e.value.archived &&
          e.value.updated >= addDays(now, -7).getTime() &&
          e.value.kind !== "activity",
      );
      messages.push(
        "Last seven days · " +
          recent.length +
          " records updated · " +
          active(items, "task").filter(
            (t) =>
              t.value.completed &&
              t.value.completed >= addDays(now, -7).getTime(),
          ).length +
          " tasks completed",
      );
      sources.push(...recent.slice(0, 12));
      return;
    }
    if (/latest journal/i.test(q)) {
      const j = active(items, "journal").sort((a, b) =>
        b.value.date.localeCompare(a.value.date),
      )[0];
      messages.push(
        j
          ? j.value.date +
              " · " +
              (j.value.privateBox
                ? "Unlock this entry in Mind."
                : j.value.body.slice(0, 3000))
          : "No journal entries.",
      );
      if (j) sources.push(j);
      return;
    }
    if (/consistent|habit/i.test(q)) {
      const habits = active(items, "habit").filter((h) =>
        q.toLowerCase().includes(h.value.title.toLowerCase()),
      );
      messages.push(
        ...(habits.length
          ? habits.map(
              (h) =>
                h.value.title +
                " · " +
                (habitStats(h.value, now.getTime()).percent ?? 0) +
                "% over 28 days",
            )
          : ["Include the exact habit name."]),
      );
      sources.push(...habits);
      return;
    }
    if (/tasks?|plan my day|priorit|postpon/i.test(q) && !/^search /i.test(q)) {
      const due = /tomorrow/i.test(q) ? day(addDays(now, 1)) : today;
      const list = tasks
        .filter((e) =>
          /postpon/i.test(q)
            ? !!e.value.postponed
            : /plan my day|priorit/i.test(q)
              ? !e.value.due || e.value.due <= today
              : e.value.due === due,
        )
        .sort(
          (a, b) =>
            ["High", "Normal", "Low"].indexOf(a.value.priority) -
            ["High", "Normal", "Low"].indexOf(b.value.priority),
        );
      messages.push(
        /plan my day|priorit/i.test(q)
          ? "Suggested order by priority · " +
              list
                .map(
                  (e) =>
                    e.value.title +
                    (e.value.minutes ? " (" + e.value.minutes + " min)" : ""),
                )
                .join(", ")
          : list.length + " open tasks · " + due,
      );
      sources.push(...list);
      return;
    }
    const hits = items
      .filter(
        (e) =>
          !e.remote &&
          e.value &&
          e.value.kind !== "activity" &&
          matches(e, q.replace(/^(search|find|read)[: ]+/i, "")),
      )
      .slice(0, 15);
    messages.push("Search · " + hits.length + " matches");
    sources.push(...hits);
  }
  function run(i: Intent, raw: string) {
    const { action, title } = i;
    if (action === "finance.expense") {
      const a = lines.find(
        (x) =>
          x.id === account &&
          x.value.detail.type === "Account" &&
          !x.value.detail.closed,
      );
      if (!a) throw Error("Select an expense account.");
      if (
        (/₹|INR/i.test(raw) && currency !== "INR") ||
        (/\$|USD/i.test(raw) && currency !== "USD")
      )
        throw Error("Change the default currency in Wealth first.");
      const v = blank("Transaction", currency, today);
      v.title = title;
      if (v.detail.type === "Transaction")
        v.detail.post = {
          ...v.detail.post,
          amount: i.amount!,
          from: a.id,
          category: title,
        };
      add(validated(v, lines));
      messages.push(
        "Expense · " +
          labelAmount(i, currency) +
          " · " +
          title +
          " · " +
          a.value.title,
      );
      return;
    }
    if (action === "body.workout") {
      if (!workouts && !changes.some((x) => x.id === dbId))
        add(db, undefined, dbId);
      const row = prefill(db, record(dbId));
      row.title = title;
      const reps = metric(db, "Reps");
      if (i.reps && reps) row.cells[reps.id] = String(i.reps);
      if (!metric(db, "Date") || (i.reps && !reps))
        throw Error("Check workout fields in Body.");
      row.cells[metric(db, "Date")!.id] = today;
      validateCells(db.fields, row.cells);
      add(row);
      messages.push("Workout · " + (i.reps ?? "") + " " + title);
      return;
    }
    if (action.endsWith(".create")) {
      const v = create(
        action === "note.create"
          ? "note"
          : action === "journal.create"
            ? "journal"
            : "task",
        title,
        now.getTime(),
      );
      if (v.kind === "task") {
        v.due = i.date ?? null;
        v.remindAt = i.alarm ?? null;
      } else v.body = title;
      add(v);
      messages.push(
        action +
          " · " +
          title +
          (i.alarm ? " · " + when(i.alarm) : i.date ? " · " + i.date : ""),
      );
      return;
    }
    const kind =
      action === "note.delete"
        ? "note"
        : action === "habit.log"
          ? "habit"
          : "task";
    const bulk = action === "task.move" && /^unfinished tasks$/i.test(title);
    const found = active(items, kind).filter((e) =>
      bulk
        ? e.value.kind === "task" && !e.value.completed
        : e.value.title.toLowerCase() === title.toLowerCase(),
    );
    if (!found.length || (!bulk && found.length !== 1))
      throw Error("Use a unique, exact " + kind + " title.");
    for (const e of found) {
      const v = e.value;
      if (action.endsWith(".delete")) add(null, e);
      else if (v.kind === "habit") {
        if (v.log[today] !== undefined) throw Error("Already logged today.");
        add(
          {
            ...v,
            log: { ...v.log, [today]: v.target },
            updated: now.getTime(),
          },
          e,
        );
      } else if (v.kind === "task") {
        if (v.completed) throw Error("Task already completed.");
        add(
          action === "task.move"
            ? {
                ...v,
                due: i.date!,
                postponed:
                  (v.postponed ?? 0) + (v.due && v.due < i.date! ? 1 : 0),
                updated: now.getTime(),
              }
            : toggle(v, now.getTime()),
          e,
        );
      }
      messages.push(action + " · " + v.title + (i.date ? " · " + i.date : ""));
    }
  }
  const parts = split(text);
  if (parts.length > 10) throw Error("Use at most ten commands.");
  for (const part of parts)
    try {
      const i = interpret(part, now);
      if (i) run(i, part);
      else retrieve(part);
    } catch (err) {
      blocked = true;
      messages.push((err as Error).message);
    }
  if (changes.length > 50) {
    blocked = true;
    messages.push("Limit changes to 50 records.");
  }
  return { changes, messages, sources: [...new Set(sources)], blocked };
}
function labelAmount(i: Intent, currency: Currency) {
  return currency + " " + i.amount;
}
