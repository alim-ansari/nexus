import { eachDayOfInterval, parseISO, format } from "date-fns";
import { active, dateKey, success } from "../planning/engine";
import { ledger, posted, totals } from "../finance/engine";
import { read, sleepMinutes } from "../life/catalog";
import type { Currency } from "../../../../packages/schemas/finance";
import type { Entry } from "../store";
export function stats(
  items: Entry[],
  from: string,
  to: string,
  currency: Currency,
) {
  const days = eachDayOfInterval({ start: parseISO(from), end: parseISO(to) });
  const inside = (key: string) => key >= from && key <= to;
  const range = (ms: number) => inside(dateKey(ms));
  const sources = new Set<Entry>();
  const bars = new Map(days.map((d) => [dateKey(d), 0]));
  function add(e: Entry, key: string) {
    if (inside(key)) {
      sources.add(e);
      bars.set(key, (bars.get(key) ?? 0) + 1);
    }
  }
  let due = 0,
    onTime = 0,
    finished = 0,
    postponed = 0,
    eligible = 0,
    met = 0,
    focus = 0,
    study = 0,
    training = 0,
    sleep = 0,
    nights = 0;
  const workouts = new Set<string>();
  const tasks = active(items, "task");
  for (const e of tasks) {
    const t = e.value;
    if (t.due && inside(t.due)) {
      due++;
      sources.add(e);
      if (t.completed && dateKey(t.completed) <= t.due) onTime++;
    }
    if (range(t.updated)) postponed += t.postponed ?? 0;
    for (const h of t.history)
      if (range(h)) {
        finished++;
        add(e, dateKey(h));
      }
  }
  for (const e of active(items, "habit")) {
    for (const d of days) {
      const k = dateKey(d),
        h = e.value;
      if (
        k > dateKey(Date.now()) ||
        k < h.startDay ||
        !h.days.includes(d.getDay()) ||
        typeof h.log[k] === "string"
      )
        continue;
      eligible++;
      if (success(h, k)) {
        met++;
        add(e, k);
      }
    }
  }
  for (const e of active(items, "focus"))
    if (e.value.finished && range(e.value.finished)) {
      focus += Math.round(e.value.elapsed / 60000);
      add(e, dateKey(e.value.finished));
    }
  for (const e of [...active(items, "course"), ...active(items, "book")])
    for (const s of e.value.sessions)
      if (inside(s.date)) {
        study += s.minutes;
        add(e, s.date);
      }
  for (const e of active(items, "journal")) add(e, e.value.date);
  const dbs = new Map(
    active(items, "database").map((d) => [d.local.id, d.value]),
  );
  for (const e of active(items, "row")) {
    const db = dbs.get(e.value.databaseId);
    if (!db || e.value.template) continue;
    const date = String(read(db, e.value, "Date"));
    if (
      ["body/Workouts", "body/Yoga"].includes(db.preset ?? "") &&
      inside(date)
    ) {
      training += Number(read(db, e.value, "Duration") ?? 0);
      workouts.add(date);
      add(e, date);
    }
    if (db.preset === "body/Sleep") {
      const key = String(read(db, e.value, "Wake time")).slice(0, 10);
      const min = sleepMinutes(db, e.value);
      if (inside(key) && min > 0 && !read(db, e.value, "Nap")) {
        sleep += min;
        nights++;
        add(e, key);
      }
    }
  }
  const lines = ledger(items, currency);
  const money = totals(
    posted(lines).filter(
      (p) => inside(p.date) && p.date <= dateKey(Date.now()),
    ),
  );
  for (const l of lines)
    if (
      l.value.detail.type === "Transaction" &&
      !l.value.detail.post.voided &&
      l.value.detail.post.date <= dateKey(Date.now())
    )
      add(l.entry, l.value.detail.post.date);
  return {
    due,
    onTime,
    finished,
    postponed,
    eligible,
    met,
    focus,
    study,
    training,
    workouts: workouts.size,
    sleep: nights ? Math.round(sleep / nights) : null,
    money,
    bars,
    sources: [...sources],
  };
}
export const brief = (s: ReturnType<typeof stats>) =>
  s.finished +
  " task completions · " +
  s.met +
  "/" +
  s.eligible +
  " habit targets · " +
  s.focus +
  " min focus · " +
  s.study +
  " min study · " +
  s.workouts +
  " active workout days";
export const dayLabel = (time: number) => format(time, "EEE, MMM d");
