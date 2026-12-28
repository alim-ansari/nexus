import { validateCells } from "../../../../packages/schemas/collections";
import { parse } from "chrono-node/en";
import { interpret, split } from "./language";
import { documentHistory } from "../mind/engine";
import { addDays, differenceInCalendarDays, parseISO } from "date-fns";
import { item, type Item, type LinkedItem } from "../../../../packages/schemas";
import { type Intent } from "../../../../packages/schemas/actions";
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
export { interpret, split };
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
  let unknown = false;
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
  function retrieve(query: string) {
    const q = query.replace(
      /^what (?:tasks? )?(?:did I (?:complete|finish)|have I (?:done|completed|finished))\b/i,
      "show completed tasks",
    );
    if (
      /^(?:i )?(?:add|make|create|set|change|remove|delete|update|rename|edit|move|complete|log|spent|replace|remind|cancel|clear|mark|archive|erase|append|finish|reschedule|reopen|postpone|push|write|take|check off|spend|reminder|pay|transfer|send)\b/i.test(
        q,
      )
    )
      throw Error(
        "I couldn’t identify that change. Try an example with the full title.",
      );
    const search = /^(?:search|find|look for)(?: for)?[: ]+(.+)$/i.exec(q);
    if (search) {
      const hits = items
        .filter(
          (e) =>
            !e.remote &&
            e.value &&
            e.value.kind !== "activity" &&
            matches(e, search[1]),
        )
        .slice(0, 15);
      messages.push(
        hits.length
          ? "Found " + hits.length + " matching items."
          : "No matching items.",
      );
      sources.push(...hits);
      return;
    }
    if (
      /^(?:list|show|read|what are) (?:me )?(?:my |all )?notes(?: (?:about|on|containing) (.+))?$/i.test(
        q,
      )
    ) {
      const topic = q.split(/ (?:about|on|containing) /i)[1];
      const results = active(items, "note").filter(
        (e) => !topic || matches(e, topic),
      );
      messages.push(results.length + " notes found.");
      sources.push(...results.slice(0, 20));
      return;
    }
    if (
      /^(?:how much|show|what|total|expenses|spending)/i.test(q) &&
      /spend|spent|expenses/i.test(q)
    ) {
      const date = /today/i.test(q)
        ? today
        : /yesterday/i.test(q)
          ? day(addDays(now, -1))
          : null;
      if (
        !date &&
        /last|ago|week|year|monday|tuesday|wednesday|thursday|friday|saturday|sunday/i.test(
          q,
        )
      )
        throw Error("Ask about today, yesterday or this month.");
      const t = totals(
        posted(lines).filter((p) =>
          date
            ? p.date === date
            : p.date <= today && p.date.startsWith(today.slice(0, 7)),
        ),
      );
      messages.push(
        "Recorded expenses · " +
          (date ?? "this month") +
          " · " +
          label(t.expense, currency),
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
    if (
      /^(?:show|what|list|which|plan|read|tell|when|tasks?|priorit|overdue)/i.test(
        q,
      ) &&
      /tasks?|plan my day|priorit|postpon|due|to[ -]?do|overdue|on my list/i.test(
        q,
      )
    ) {
      const planning = /plan my day|priorit/i.test(q);
      const completed = /\b(?:done|completed|finished)\b/i.test(q);
      const all =
        /\ball (?:my )?tasks\b/i.test(q) &&
        !/\b(?:open|unfinished|incomplete|overdue|postponed)\b/i.test(q) &&
        !completed;
      const tasks = active(items, "task").filter(
        (e) => all || !!e.value.completed === completed,
      );
      const dates = parse(q, now, { forwardDate: !completed });
      if (dates.length > 1 || dates[0]?.end)
        throw Error("Ask for one day at a time.");
      if (/\b(?:week|month|year|weekend)\b/i.test(q))
        throw Error("Ask for one day at a time.");
      const due = dates[0] ? day(dates[0].date()) : null;
      const list = tasks
        .filter((e) => {
          const t = e.value;
          if (/overdue/i.test(q)) return !!t.due && t.due < today;
          if (/postpon/i.test(q)) return !!t.postponed;
          if (due)
            return completed && t.completed
              ? day(t.completed) === due
              : t.due === due;
          return !planning || !t.due || t.due <= today;
        })
        .sort(
          (a, b) =>
            ["High", "Normal", "Low"].indexOf(a.value.priority) -
            ["High", "Normal", "Low"].indexOf(b.value.priority),
        );
      const heading = planning
        ? "Suggested order by priority"
        : list.length +
          (completed ? " completed" : all ? "" : " open") +
          (list.length === 1 ? " task" : " tasks") +
          (due ? " · " + due : "");
      messages.push(
        heading +
          (list.length
            ? " · " +
              list
                .slice(0, 10)
                .map((e) => e.value.title)
                .join(", ")
            : ""),
      );
      sources.push(...list.slice(0, 50));
      return;
    }
    const hits = items
      .filter(
        (e) =>
          !e.remote && e.value && e.value.kind !== "activity" && matches(e, q),
      )
      .slice(0, 15);
    unknown = true;
    messages.push(
      hits.length
        ? "Search · " + hits.length + " matches"
        : "I couldn’t match that request. Try one of the examples.",
    );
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
      if (!a)
        throw Error(
          lines.some(
            (x) => x.value.detail.type === "Account" && !x.value.detail.closed,
          )
            ? "Select an expense account."
            : "Create an open " + currency + " account in Wealth first.",
        );
      if (
        (/₹|\b(?:INR|rupees?)\b/i.test(raw) && currency !== "INR") ||
        (/\$|\b(?:USD|dollars?)\b/i.test(raw) && currency !== "USD")
      )
        throw Error("Change the default currency in Wealth first.");
      const v = blank("Transaction", currency, today);
      v.title = title;
      if (v.detail.type === "Transaction")
        v.detail.post = {
          ...v.detail.post,
          amount: i.amount,
          from: a.id,
          category: title,
        };
      add(validated(v, lines));
      messages.push(
        "Expense · " +
          currency +
          " " +
          i.amount +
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
    if (
      action === "task.create" ||
      action === "journal.create" ||
      action === "note.create"
    ) {
      const v = create(
        action === "note.create"
          ? "note"
          : action === "journal.create"
            ? "journal"
            : "task",
        title,
        now.getTime(),
      );
      if (v.kind === "task" && i.action === "task.create") {
        v.due = i.date ?? null;
        v.remindAt = i.alarm ?? null;
        messages.push(
          "Create task · " +
            title +
            (i.alarm
              ? " · Remind " + when(i.alarm)
              : i.date
                ? " · Due " + i.date
                : ""),
        );
      } else if (i.action !== "task.create") {
        v.body = i.content ?? title;
        messages.push(
          (action === "note.create" ? "Create note" : "New journal entry") +
            " · " +
            title +
            (i.content ? " — " + i.content : ""),
        );
      }
      add(v);
      return;
    }
    const kind = action.startsWith("note.")
      ? "note"
      : action === "habit.log"
        ? "habit"
        : "task";
    const bulk =
      action === "task.move" &&
      /^unfinished tasks$/i.test(title) &&
      /^(?:move|reschedule|postpone|push)[: ]+unfinished tasks /i.test(raw);
    if (
      bulk &&
      items.some(
        (e) =>
          e.remote && (e.value?.kind === "task" || e.other?.kind === "task"),
      )
    )
      throw Error("Resolve task conflicts before moving unfinished tasks.");
    const key = (name: string) =>
      name
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ")
        .replace(/[.!?]+$/, "");
    const same = (value: Item | null | undefined) =>
      value?.kind === kind && key(value.title) === key(title);
    if (
      !bulk &&
      items.some((e) => e.remote && (same(e.value) || same(e.other)))
    )
      throw Error(
        "Resolve the conflict on “" + title + "” before using it here.",
      );
    const available = active(items, kind);
    const found = available.filter((e) =>
      bulk ? e.value.kind === "task" && !e.value.completed : same(e.value),
    );
    if (!found.length || (!bulk && found.length !== 1)) {
      const options = available.filter((e) => matches(e, title)).slice(0, 5);
      sources.push(...options);
      throw Error(
        bulk
          ? "No unfinished tasks."
          : found.length
            ? "More than one " +
              kind +
              " is called “" +
              title +
              "”. Open the one you mean."
            : "No exact " +
              kind +
              " named “" +
              title +
              "”. Use the full title.",
      );
    }
    for (const e of found) {
      const v = e.value;
      const updated = now.getTime();
      if (action === "note.read" || action === "task.read") {
        sources.push(e);
        messages.push(
          [
            v.title,
            v.kind === "task"
              ? v.completed
                ? "Completed"
                : v.due
                  ? "Due " + v.due
                  : "Open"
              : null,
            v.kind === "task" && v.remindAt
              ? "Reminder " + when(v.remindAt)
              : null,
            v.body.length > 3000 ? v.body.slice(0, 3000) + "…" : v.body,
          ]
            .filter(Boolean)
            .join(" · "),
        );
      } else if (action === "task.delete" || action === "note.delete") {
        add(null, e);
        messages.push("Delete " + kind + " · " + v.title);
      } else if (
        v.kind === "note" &&
        (i.action === "note.update" ||
          i.action === "note.append" ||
          i.action === "note.rename")
      ) {
        const next = { ...v, updated };
        if (i.action === "note.rename") next.title = i.replacement;
        else if (i.action === "note.append")
          next.body = [v.body, i.content].filter(Boolean).join("\n");
        else next.body = i.content;
        next.versions = documentHistory(v, next);
        add(next, e);
        messages.push(
          i.action === "note.rename"
            ? "Rename note · " + v.title + " → " + next.title
            : (i.action === "note.append" ? "Append to " : "Replace text in ") +
                v.title +
                " · " +
                i.content,
        );
      } else if (v.kind === "habit" && action === "habit.log") {
        if (v.log[today] !== undefined) throw Error("Already logged today.");
        add({ ...v, log: { ...v.log, [today]: v.target }, updated }, e);
        messages.push("Log habit · " + v.title);
      } else if (v.kind === "task") {
        if (action === "task.rename") {
          add({ ...v, title: i.replacement, updated }, e);
          messages.push("Rename task · " + v.title + " → " + i.replacement);
        } else if (action === "task.reopen" || action === "task.complete") {
          if (!!v.completed !== (action === "task.reopen"))
            throw Error(
              v.completed ? "Task already completed." : "Task is already open.",
            );
          const next = toggle(v, updated);
          add(next, e);
          messages.push(
            (v.completed ? "Reopen task" : "Complete task") +
              " · " +
              v.title +
              (!next.completed && next.due && !v.completed
                ? " · Next due " + next.due
                : ""),
          );
        } else if (action === "task.move") {
          if (v.completed) throw Error("Reopen this task first.");
          if (!v.due && (v.remindAt || v.extraReminders?.length))
            throw Error(
              "Set the due date in the task editor to check the existing reminders.",
            );
          const diff = v.due
            ? differenceInCalendarDays(parseISO(i.date), parseISO(v.due))
            : 0;
          const shift = (t: number) => +addDays(t, diff);
          const remindAt = i.alarm ?? (v.remindAt ? shift(v.remindAt) : null);
          const extraReminders = v.extraReminders?.map(shift);
          if (remindAt && remindAt <= updated)
            throw Error(
              "The new reminder would be in the past. Include a future time.",
            );
          if (remindAt && extraReminders?.some((t) => t <= remindAt))
            throw Error("Review multiple reminders in the task editor.");
          add(
            {
              ...v,
              updated,
              due: i.date,
              remindAt,
              extraReminders,
              postponed: (v.postponed ?? 0) + (diff > 0 ? 1 : 0),
            },
            e,
          );
          messages.push(
            "Move task · " +
              v.title +
              " → " +
              i.date +
              (remindAt ? " · Remind " + when(remindAt) : "") +
              (extraReminders?.length
                ? " · " + extraReminders.map(when).join(", ")
                : ""),
          );
        } else throw Error("That task change is unavailable.");
      } else throw Error("That change is unavailable.");
    }
  }
  const parts = split(text);
  if (!parts.length || text.length > 4000)
    throw Error("Enter a command up to 4,000 characters.");
  if (parts.length > 10) throw Error("Use at most ten commands.");
  for (const part of parts)
    try {
      const i = interpret(part, now);
      if (i) run(i, part);
      else retrieve(part);
    } catch (err) {
      blocked = true;
      messages.push(
        err instanceof Error && err.name === "ZodError"
          ? "Check the action, title and values, then try again."
          : (err as Error).message,
      );
    }
  if (unknown && changes.length) {
    blocked = true;
    messages.push(
      "One line was unclear. Use a separate request for searching or start it with “Search”.",
    );
  }
  if (changes.length > 50) {
    blocked = true;
    messages.push("Limit changes to 50 records.");
  }
  return {
    changes: blocked ? [] : changes,
    messages,
    sources: [...new Set(sources)],
    blocked,
  };
}

// A sync can introduce a second match or change the target after preview.
export function sameProposal(before: Review, current: Review) {
  return (
    !before.blocked &&
    !current.blocked &&
    before.messages.length === current.messages.length &&
    before.messages.every((m, i) => m === current.messages[i]) &&
    before.changes.length === current.changes.length &&
    before.changes.every((change, i) => {
      const latest = current.changes[i];
      return (
        change.before?.local.id === latest.before?.local.id &&
        change.before?.local.operation === latest.before?.local.operation &&
        change.value?.kind === latest.value?.kind
      );
    })
  );
}
