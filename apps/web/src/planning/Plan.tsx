import { Filters } from "../controls";
import { Overview, horizons, type Horizon } from "./Horizon";
import { lazy, Suspense, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { addDays, format, parseISO } from "date-fns";
import type { Item, RecordOf, Vault } from "../../../../packages/schemas";
import type { Entry } from "../store";
import { create, day, tasks } from "../productivity/engine";
import type { Actions } from "../productivity/Lists";
import {
  active,
  capacity,
  plans,
  planLabels,
  schedule,
  type Plan,
} from "./engine";
import { Tracking } from "./Tracking";
import { Focus } from "./Focus";
const Calendar = lazy(() => import("./Calendar"));
export type PlanningProps = {
  vault: Vault;
  items: Entry[];
  actions: Actions;
  view: Plan;
  date: string;
  select: (date: string) => void;
  compose: (v: Item) => void;
  commit: (v: Item, e?: Entry) => void;
  importEvents: (items: Item[]) => Promise<void>;
};
export function fresh<
  K extends Exclude<
    Item["kind"],
    "database" | "row" | "finance" | "activity" | "rule"
  >,
>(kind: K, title = "") {
  return create(kind, title) as RecordOf<K>;
}
export default function Planning(p: PlanningProps) {
  const { view, items, actions, compose, date } = p;
  const add = () => {
    if (view === "planner" || view === "event") {
      const start = +parseISO(date + "T09:00");
      compose({ ...fresh("event"), start, end: start + 3600000 });
    } else if (view !== "focus") compose(create(view));
  };
  const kind = view === "planner" ? "event" : view;
  return (
    <div className="planning">
      <div className="flex justify-between items-center gap-2">
        <h2>{plans[view]}</h2>
        {view !== "focus" &&
          (view !== "routine" || active(items, "habit").length > 0) && (
            <button className="primary" onClick={add}>
              <Plus size={18} />
              New {planLabels[kind]}
            </button>
          )}
      </div>
      <Filters value={view}>
        {(Object.keys(plans) as Plan[]).map((k) => (
          <button
            key={k}
            aria-pressed={view === k}
            onClick={() => actions.go(k)}
          >
            {plans[k]}
          </button>
        ))}
      </Filters>
      {view === "planner" ? (
        <Planner {...p} />
      ) : view === "event" ? (
        <Suspense fallback={<p>Loading calendar…</p>}>
          <Calendar {...p} />
        </Suspense>
      ) : view === "project" || view === "goal" ? (
        <Objectives {...p} category={view} />
      ) : view === "focus" ? (
        <Focus {...p} />
      ) : view === "routine" &&
        !active(items, "habit").length &&
        !active(items, "routine").length ? (
        <p className="box">
          Create a habit first, then combine habits into a routine.
        </p>
      ) : (
        <Tracking {...p} />
      )}
    </div>
  );
}
export function DatePicker({
  date,
  select,
}: {
  date: string;
  select: (s: string) => void;
}) {
  return (
    <div className="datePick">
      <button
        aria-label="Previous day"
        onClick={() => select(day(addDays(parseISO(date), -1)))}
      >
        <ChevronLeft />
      </button>
      <input
        aria-label="Selected date"
        type="date"
        value={date}
        onChange={(e) => {
          if (e.target.value) select(e.target.value);
        }}
      />
      <button
        aria-label="Next day"
        onClick={() => select(day(addDays(parseISO(date), 1)))}
      >
        <ChevronRight />
      </button>
      <button className="secondary" onClick={() => select(day(Date.now()))}>
        Today
      </button>
    </div>
  );
}
function Planner(p: PlanningProps) {
  const { date, items, actions, compose } = p;
  const [range, setRange] = useState<Horizon>("Day");
  const [from, setFrom] = useState("09:00");
  const [to, setTo] = useState("17:00");
  const morning = parseISO(date);
  const slots = schedule(items, +morning, +addDays(morning, 1));
  const start = +parseISO(date + "T" + from),
    end = +parseISO(date + "T" + to);
  const window = capacity(slots, start, end);
  const conflicts = capacity(slots, +morning, +addDays(morning, 1)).clashes;
  const candidates = tasks(items, "Open", actions.now).filter(
    (e) => !slots.some((s) => s.entry.value.taskId === e.local.id),
  );
  const required = candidates.reduce(
    (sum, e) =>
      sum +
      (e.value?.kind === "task" && e.value.due && e.value.due <= date
        ? (e.value.minutes ?? 30)
        : 0),
    0,
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <DatePicker {...p} />
        <select
          className="horizon"
          aria-label="Planning horizon"
          value={range}
          onChange={(e) => setRange(e.target.value as Horizon)}
        >
          {horizons.map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      </div>
      {range !== "Day" ? (
        <Overview {...p} range={range} />
      ) : (
        <>
          <div className="box dayplan">
            <h3>{format(morning, "EEEE, MMMM d")}</h3>
            <details className="window-options">
              <summary>
                Planning hours · {from} – {to}
                {active(items, "event").length > 0 && " · Reuse a time block"}
              </summary>
              {active(items, "event").length > 0 && (
                <select
                  className="horizon mt-3"
                  aria-label="Reuse a time block"
                  value=""
                  onChange={(e) => {
                    const template = active(items, "event").find(
                      (t) => t.local.id === e.target.value,
                    );
                    if (!template) return;
                    const v = template.value;
                    const base = v.allDay
                      ? Date.parse(date + "T00:00Z")
                      : +parseISO(date + "T" + format(v.start, "HH:mm"));
                    compose({
                      ...v,
                      start: base,
                      end: base + (v.end - v.start),
                      repeat: "Never",
                      until: null,
                      remindAt: null,
                      taskId: null,
                    });
                  }}
                >
                  <option value="" disabled>
                    Reuse a time block…
                  </option>
                  {active(items, "event").map((t) => (
                    <option key={t.local.id} value={t.local.id}>
                      {t.value.title}
                    </option>
                  ))}
                </select>
              )}
              <div className="hours">
                <label>
                  From
                  <input
                    type="time"
                    value={from}
                    onChange={(e) => {
                      setFrom(e.target.value);
                    }}
                  />
                </label>
                <label>
                  Until
                  <input
                    type="time"
                    value={to}
                    onChange={(e) => {
                      setTo(e.target.value);
                    }}
                  />
                </label>
              </div>
            </details>
            {end > start ? (
              <p className="summary">
                {window.busy} min scheduled · {window.free} min free ·{" "}
                {required} min of unblocked tasks due by this day
              </p>
            ) : (
              <p role="alert">The planning window must end after it starts.</p>
            )}
            {!slots.length && <p className="quiet">No blocks on this day.</p>}
            {slots.map((s) => (
              <button
                className="slot"
                key={s.entry.local.id + s.start}
                onClick={() => actions.open(s.entry)}
              >
                <small>
                  {s.entry.value.allDay
                    ? "All day"
                    : format(s.start, "HH:mm") + " – " + format(s.end, "HH:mm")}
                </small>
                <span>{s.entry.value.title}</span>
                {conflicts.has(s.entry.local.id) && (
                  <span className="danger">Overlap</span>
                )}
              </button>
            ))}
          </div>
          <div className="box mt-5">
            <h3>Plan open tasks</h3>
            <p className="help">
              Suggested blocks use the first available gap. Tasks without
              estimates use 30 minutes.
            </p>
            {!candidates.length && (
              <button
                className="secondary mt-4"
                onClick={() => actions.add("task")}
              >
                New task
              </button>
            )}
            {candidates.map((e) => {
              if (e.value?.kind !== "task") return null;
              const v = e.value,
                minutes = v.minutes ?? 30;
              const earliest =
                date === day(actions.now)
                  ? Math.ceil(actions.now / 60000) * 60000
                  : start;
              const gap = window.gaps.find(
                (g) => g.end - Math.max(earliest, g.start) >= minutes * 60000,
              );
              const time = gap ? Math.max(earliest, gap.start) : 0;
              return (
                <div className="slot" key={e.local.id}>
                  <button className="plain" onClick={() => actions.open(e)}>
                    {v.title}
                    <small>
                      {v.priority} · {minutes} min
                      {v.due ? " · Due " + v.due : ""}
                    </small>
                  </button>
                  {gap ? (
                    <button
                      className="secondary"
                      onClick={() =>
                        compose({
                          ...fresh("event", v.title),
                          taskId: e.local.id,
                          start: time,
                          end: time + minutes * 60000,
                        })
                      }
                    >
                      Block {format(time, "HH:mm")}
                    </button>
                  ) : (
                    <small>No gap fits</small>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
function Objectives({
  items,
  actions,
  compose,
  commit,
  category,
}: PlanningProps & { category: "project" | "goal" }) {
  const rows = active(items, category);
  return (
    <div className="grid gap-4">
      {!rows.length && (
        <p className="box">
          {category === "project"
            ? "Create a project to group tasks and track milestones."
            : "Set a measurable target and link projects or habits to it."}
        </p>
      )}
      {rows.map((e) => {
        const v = e.value,
          id = e.local.id;
        const linked =
          category === "project"
            ? active(items, "task").filter((t) => t.value.projectId === id)
            : [...active(items, "project"), ...active(items, "habit")].filter(
                (t) => t.value.goalId === id,
              );
        const done = linked.filter(
          (t) => t.value.kind === "task" && t.value.completed,
        ).length;
        const total =
          v.kind === "goal" ? v.target : linked.length + v.milestones.length;
        const amount =
          v.kind === "goal"
            ? v.progress
            : done + v.milestones.filter((m) => m.done).length;
        return (
          <section className="box objective" key={id}>
            <button className="plain" onClick={() => actions.open(e)}>
              <h3>{v.title}</h3>
              <small>
                {v.due ? "Due " + v.due : "No deadline"}
                {v.kind === "goal" && v.review ? " · Review " + v.review : ""}
              </small>
            </button>
            {v.body && <p className="whitespace-pre-wrap my-3">{v.body}</p>}
            <div className="meter">
              <progress max={total || 1} value={amount} aria-label="Progress" />
              <span>
                {amount} / {total} {v.kind === "goal" ? v.unit : "done"}
              </span>
            </div>
            {v.milestones.map((m, i) => (
              <label key={i} className="checkfield">
                <input
                  type="checkbox"
                  checked={m.done}
                  disabled={actions.busy}
                  onChange={() =>
                    commit(
                      {
                        ...v,
                        milestones: v.milestones.map((x, j) =>
                          i === j ? { ...x, done: !x.done } : x,
                        ),
                      },
                      e,
                    )
                  }
                />
                {m.name}
              </label>
            ))}
            {linked.map((t) => (
              <div className="slot" key={t.local.id}>
                {t.value.kind === "task" && (
                  <input
                    aria-label={"Complete " + t.value.title}
                    type="checkbox"
                    checked={!!t.value.completed}
                    onChange={() => actions.toggle(t)}
                    disabled={actions.busy}
                  />
                )}
                <button onClick={() => actions.open(t)}>{t.value.title}</button>
              </div>
            ))}
            <div className="flex gap-3 flex-wrap mt-4">
              <button className="secondary" onClick={() => actions.open(e)}>
                Edit {category}
              </button>
              {v.kind === "project" ? (
                <>
                  <button
                    className="secondary"
                    onClick={() => compose({ ...fresh("task"), projectId: id })}
                  >
                    Add task
                  </button>
                  <button
                    onClick={() =>
                      compose({
                        ...v,
                        title: "",
                        milestones: v.milestones.map((m) => ({
                          ...m,
                          done: false,
                        })),
                        due: null,
                        remindAt: null,
                      })
                    }
                  >
                    Use as template
                  </button>
                </>
              ) : (
                <button
                  className="secondary"
                  onClick={() => compose({ ...fresh("project"), goalId: id })}
                >
                  Add project
                </button>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
