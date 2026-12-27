import { format, parseISO } from "date-fns";
import { active, habitStats, success, weekdays, type Row } from "./engine";
import { DatePicker, type PlanningProps } from "./Plan";
import { day } from "../productivity/engine";
export function Tracking(p: PlanningProps) {
  const { items, view, date, actions, compose } = p;
  const habits = active(items, "habit"),
    routines = active(items, "routine");
  const weekday = parseISO(date).getDay();
  return (
    <>
      <DatePicker {...p} />
      <div className="grid gap-4">
        {view === "habit"
          ? habits.map((e) => (
              <Habit key={e.local.id + date} {...p} entry={e} />
            ))
          : routines.map((e) => (
              <div key={e.local.id} className="box">
                <button className="plain" onClick={() => actions.open(e)}>
                  <h3>{e.value.title}</h3>
                  <small>
                    {e.value.days.map((d) => weekdays[d]).join(" · ")}
                    {!e.value.days.includes(weekday) && " · Rest day"}
                  </small>
                </button>
                {e.value.habitIds.map((id) => {
                  const h = habits.find((row) => row.local.id === id);
                  return h ? (
                    <Habit key={id + date} {...p} entry={h} compact />
                  ) : (
                    <p key={id}>
                      Habit unavailable. Edit this routine to replace it.
                    </p>
                  );
                })}
                <div className="flex flex-wrap gap-4 mt-4">
                  <button className="secondary" onClick={() => actions.open(e)}>
                    Edit routine
                  </button>
                  <button
                    onClick={() =>
                      compose({ ...e.value, title: "", remindAt: null })
                    }
                  >
                    Use as template
                  </button>
                </div>
              </div>
            ))}
        {view === "habit" && !habits.length && (
          <p className="box">
            Choose your days and a target to start tracking a habit.
          </p>
        )}
        {view === "routine" && !routines.length && (
          <p className="box">
            Group your habits in the order you want to follow them.
          </p>
        )}
      </div>
    </>
  );
}
function Habit({
  date,
  actions,
  commit,
  entry,
  compact,
  select,
}: PlanningProps & { entry: Row<"habit">; compact?: boolean }) {
  const h = entry.value,
    record = h.log[date],
    met = success(h, date);
  const stats = habitStats(h, actions.now);
  const update = (value?: number | string) => {
    const log = { ...h.log };
    if (value === undefined) delete log[date];
    else log[date] = value;
    commit({ ...h, log }, entry);
  };
  const rest = !h.days.includes(parseISO(date).getDay()) || date < h.startDay;
  return (
    <section className={compact ? "habit compact" : "box habit"}>
      <button className="plain" onClick={() => actions.open(entry)}>
        <h3>{h.title}</h3>
        <small>
          {h.reduce ? "At most" : "At least"} {h.target} {h.unit} ·{" "}
          {h.days.map((i) => weekdays[i]).join(" ")}
        </small>
      </button>
      {!compact && (
        <>
          <div className="heat">
            {stats.cells.map((c) => (
              <button
                key={c.key}
                title={c.key}
                aria-label={"Review " + c.key}
                onClick={() => select(c.key)}
                className={
                  !c.scheduled
                    ? "rest"
                    : c.skipped
                      ? "skip"
                      : c.met
                        ? "met"
                        : ""
                }
              />
            ))}
          </div>
          <small>
            {stats.streak} scheduled days in a row · {stats.percent ?? "–"}%
            over the past 28 days
          </small>
        </>
      )}
      <p className="my-2">
        {format(parseISO(date), "MMM d")} ·{" "}
        {typeof record === "string"
          ? "Skipped · " + record
          : record !== undefined
            ? record + " " + h.unit + (met ? " · Target met" : "")
            : rest
              ? "Rest day"
              : "No entry"}
      </p>
      {date <= day(actions.now) && (
        <form
          className="logline"
          key={String(record)}
          onSubmit={(e) => {
            e.preventDefault();
            update(Number(new FormData(e.currentTarget).get("amount")));
          }}
        >
          <input
            name="amount"
            required
            aria-label={"Amount for " + h.title}
            type="number"
            min={0}
            max={1e9}
            step="any"
            defaultValue={
              typeof record === "number" ? record : h.reduce ? 0 : h.target
            }
          />
          <button className="secondary" disabled={actions.busy}>
            Log
          </button>
          <button
            type="button"
            disabled={actions.busy}
            onClick={() => {
              const reason = prompt(
                "Reason for skipping (up to 80 characters)",
              )?.trim();
              if (reason) update(reason);
            }}
          >
            Skip
          </button>
          {record !== undefined && (
            <button
              type="button"
              disabled={actions.busy}
              onClick={() => update()}
            >
              Clear
            </button>
          )}
        </form>
      )}
    </section>
  );
}
