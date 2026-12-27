import {
  addDays,
  addMonths,
  addYears,
  format,
  parseISO,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
} from "date-fns";
import { active, dateKey } from "./engine";
import type { PlanningProps } from "./Plan";
import { create, names } from "../productivity/engine";

export const horizons = [
  "Day",
  "Week",
  "Month",
  "Quarter",
  "Year",
  "Five years",
  "Lifetime",
] as const;
export type Horizon = (typeof horizons)[number];
export function period(anchor: Date, range: Horizon) {
  const jan = startOfYear(anchor);
  switch (range) {
    case "Day":
      return [anchor, addDays(anchor, 1)];
    case "Week": {
      const monday = startOfWeek(anchor, { weekStartsOn: 1 });
      return [monday, addDays(monday, 7)];
    }
    case "Month":
      return [startOfMonth(anchor), addMonths(startOfMonth(anchor), 1)];
    case "Quarter":
      return [startOfQuarter(anchor), addMonths(startOfQuarter(anchor), 3)];
    case "Year":
      return [jan, addYears(jan, 1)];
    case "Five years":
      return [jan, addYears(jan, 5)];
    case "Lifetime":
      return [];
  }
}
export function Overview({
  items,
  date,
  range,
  actions,
  compose,
}: PlanningProps & { range: Horizon }) {
  const [from, to] = period(parseISO(date), range);
  const rows = [
    ...active(items, "task").filter((e) => !e.value.completed),
    ...active(items, "goal"),
    ...active(items, "project"),
  ]
    .filter(
      (e) =>
        !from ||
        (e.value.due &&
          e.value.due >= dateKey(from) &&
          e.value.due < dateKey(to)),
    )
    .sort((a, b) => (a.value.due ?? "z").localeCompare(b.value.due ?? "z"));
  const taskTime = rows.reduce(
    (total, e) =>
      total + (e.value.kind === "task" ? (e.value.minutes ?? 30) : 0),
    0,
  );
  return (
    <section className="box">
      <h3>
        {from
          ? format(from, "MMM d, yyyy") +
            " – " +
            format(addDays(to, -1), "MMM d, yyyy")
          : "All deadlines and undated plans"}
      </h3>
      <p className="summary">
        {rows.length} plans · {taskTime} min of open tasks
      </p>
      <div className="flex flex-wrap gap-3">
        {(["goal", "project", "task"] as const).map((k) => (
          <button
            className="secondary"
            key={k}
            onClick={() => {
              const v = create(k);
              if ("due" in v) v.due = to ? dateKey(addDays(to, -1)) : null;
              compose(v);
            }}
          >
            New {k}
          </button>
        ))}
      </div>
      {rows.map((e) => (
        <button
          key={e.local.id}
          className="slot"
          onClick={() => actions.open(e)}
        >
          <small>
            {e.value.due ?? "Undated"} · {names[e.value.kind]}
          </small>
          {e.value.title}
        </button>
      ))}
    </section>
  );
}
