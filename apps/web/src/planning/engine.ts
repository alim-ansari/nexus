import { TZDate } from "@date-fns/tz";
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  format,
  parseISO,
  startOfDay,
} from "date-fns";
import type { Item, RecordOf } from "../../../../packages/schemas";
import type { Entry } from "../store";
export const plans = {
  planner: "Planner",
  event: "Calendar",
  project: "Projects",
  goal: "Goals",
  habit: "Habits",
  routine: "Routines",
  focus: "Focus",
};
export type Plan = keyof typeof plans;
export type PlanKind = Exclude<Plan, "planner">;
export const planLabels = {
  event: "event",
  project: "project",
  goal: "goal",
  habit: "habit",
  routine: "routine",
  focus: "session",
};
export const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const systemZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;
export const dateKey = (d: number | Date) => format(d, "yyyy-MM-dd");
export const zoneTime = (t: number, zone: string) =>
  format(new TZDate(t, zone), "yyyy-MM-dd'T'HH:mm");
export function instant(text: string, zone: string) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(text))
    throw Error("Enter both date and time.");
  const [y, m, d, h, min] = text.split(/[-T:]/).map(Number);
  const time = +new TZDate(y, m - 1, d, h, min, zone);
  if (!Number.isFinite(time) || zoneTime(time, zone) !== text)
    throw Error(
      "Invalid local time. Check the time zone and daylight saving change.",
    );
  return time;
}
export function defaults(kind: PlanKind, now: number) {
  const days = [1, 2, 3, 4, 5, 6, 0];
  switch (kind) {
    case "event": {
      const start = (Math.floor(now / 1800000) + 1) * 1800000;
      return {
        kind,
        start,
        end: start + 3600000,
        allDay: false,
        zone: systemZone(),
        calendar: "Personal",
        repeat: "Never" as const,
        until: null,
        taskId: null,
      };
    }
    case "project":
      return { kind, goalId: null, due: null, milestones: [], resources: "" };
    case "goal":
      return {
        kind,
        due: null,
        review: null,
        target: 100,
        unit: "%",
        progress: 0,
        log: [],
        milestones: [],
      };
    case "habit":
      return {
        kind,
        days,
        startDay: dateKey(now),
        target: 1,
        unit: "times",
        reduce: false,
        goalId: null,
        log: {},
      };
    case "routine":
      return { kind, days, habitIds: [] };
    case "focus":
      return {
        kind,
        mode: "Pomodoro" as const,
        started: now,
        runningSince: now,
        elapsed: 0,
        finished: null,
        minutes: 25,
        taskId: null,
        projectId: null,
        distractions: 0,
      };
  }
}
export type Row<K extends Item["kind"]> = Entry & { value: RecordOf<K> };
export function active<K extends Item["kind"]>(items: Entry[], kind: K) {
  return items.filter(
    (e): e is Row<K> =>
      !e.remote && e.value?.kind === kind && !e.value.archived,
  );
}
export type Slot = { start: number; end: number; entry: Row<"event"> };
export function occurrences(entry: Row<"event">, from: number, to: number) {
  const { start, end, repeat, zone, allDay, until } = entry.value;
  const result: Slot[] = [];
  const anchor = new TZDate(start, allDay ? "UTC" : zone);
  const local = (d: Date) => (allDay ? +parseISO(dateKey(d)) : +d);
  const span = end - start;
  const interval = repeat === "Weekly" ? 7 : 1;
  const skip =
    repeat === "Monthly"
      ? 0
      : Math.max(
          0,
          Math.floor((from - start - span) / 86400000 / interval) - 2,
        );
  for (let i = repeat === "Never" ? 0 : skip; i < 100000; i++) {
    const d =
      i === 0
        ? anchor
        : repeat === "Monthly"
          ? addMonths(anchor, i)
          : addDays(anchor, i * interval);
    const a = local(d),
      b = allDay ? +addDays(a, span / 86400000) : a + span;
    if (a >= to || (until && dateKey(d) > until)) break;
    if (b > from) result.push({ start: a, end: b, entry });
    if (repeat === "Never") break;
  }
  return result;
}
export function schedule(items: Entry[], from: number, to: number) {
  return active(items, "event")
    .flatMap((e) => occurrences(e, from, to))
    .sort((a, b) => a.start - b.start);
}
export function capacity(slots: Slot[], from: number, to: number) {
  let cursor = from,
    busy = 0;
  const gaps: { start: number; end: number }[] = [],
    clashes = new Set<string>();
  let latest: Slot | undefined;
  for (const s of [...slots].sort((a, b) => a.start - b.start)) {
    const a = Math.max(from, s.start),
      b = Math.min(to, s.end);
    if (b <= a) continue;
    if (latest && a < latest.end) {
      clashes.add(latest.entry.local.id);
      clashes.add(s.entry.local.id);
    }
    if (!latest || latest.end < b) latest = s;
    if (a > cursor) gaps.push({ start: cursor, end: a });
    busy += Math.max(0, b - Math.max(a, cursor));
    cursor = Math.max(cursor, b);
  }
  if (cursor < to) gaps.push({ start: cursor, end: to });
  return {
    busy: Math.round(busy / 60000),
    free: Math.round((to - from - busy) / 60000),
    gaps,
    clashes,
  };
}
export function success(h: RecordOf<"habit">, day: string) {
  const n = h.log[day];
  return typeof n === "number" && (h.reduce ? n <= h.target : n >= h.target);
}
export function habitStats(h: RecordOf<"habit">, now: number) {
  let streak = 0,
    total = 0,
    done = 0,
    continuous = true;
  const cells = [];
  const length = differenceInCalendarDays(
    startOfDay(now),
    parseISO(h.startDay),
  );
  for (let i = 0; i <= Math.max(27, Math.min(length, 36500)); i++) {
    const date = addDays(now, -i),
      key = dateKey(date);
    const scheduled = key >= h.startDay && h.days.includes(date.getDay());
    const skipped = typeof h.log[key] === "string",
      met = success(h, key);
    if (i < 28) cells.unshift({ key, scheduled, skipped, met });
    if (!scheduled || skipped) continue;
    if (i < 28) {
      total++;
      if (met) done++;
    }
    if (met && continuous) streak++;
    if (!met && i > 0) continuous = false;
    if (!continuous && i >= 27) break;
  }
  return {
    streak,
    cells,
    percent: total ? Math.round((100 * done) / total) : null,
  };
}
export function elapsed(v: RecordOf<"focus">, now: number) {
  const ms =
    v.elapsed + (v.runningSince ? Math.max(0, now - v.runningSince) : 0);
  return v.mode === "Stopwatch" ? ms : Math.min(ms, v.minutes * 60000);
}
export function clock(ms: number) {
  const sec = Math.floor(ms / 1000);
  return [Math.floor(sec / 3600), Math.floor(sec / 60) % 60, sec % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
