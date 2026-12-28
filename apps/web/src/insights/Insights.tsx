import { Filters } from "../controls";
import { useState, useMemo } from "react";
import {
  addDays,
  differenceInCalendarDays,
  parseISO,
  startOfWeek,
  startOfYear,
  startOfMonth,
} from "date-fns";
import { active, dateKey } from "../planning/engine";
import { decimal, type Currency } from "../../../../packages/schemas/finance";
import { label } from "../finance/engine";
import { stats, brief, dayLabel } from "./stats";
import type { Entry } from "../store";
import "./styles.css";
type Props = { items: Entry[]; currency: Currency; now: number };
const periods = ["Today", "Week", "Month", "Year", "Custom"] as const;
export function Brief({
  items,
  currency,
  now,
  open,
}: { open: () => void } & Props) {
  const end = dateKey(now);
  const s = useMemo(
    () => stats(items, end, end, currency),
    [items, end, currency],
  );
  const due = active(items, "task").filter(
    (e) => !e.value.completed && e.value.due && e.value.due <= end,
  );
  return (
    <div className="box brief">
      <div className="flex justify-between flex-wrap gap-3">
        <h3>Daily briefing</h3>
        <button onClick={open}>Review insights</button>
      </div>
      <p>{brief(s)}</p>
      <p>
        {label(s.money.expense, currency)} spent · {due.length} tasks due or
        overdue
      </p>
      {due.length > 0 && (
        <p>
          Suggested first task ·{" "}
          {
            due.sort(
              (a, b) =>
                ["High", "Normal", "Low"].indexOf(a.value.priority) -
                ["High", "Normal", "Low"].indexOf(b.value.priority),
            )[0].value.title
          }
        </p>
      )}
    </div>
  );
}
export default function Insights({
  items,
  currency,
  now,
  open,
}: { open: (e: Entry) => void } & Props) {
  const [period, choose] = useState<(typeof periods)[number]>("Week");
  const [start, from] = useState(dateKey(addDays(now, -6)));
  const [finish, to] = useState(dateKey(now));
  const [filter, drill] = useState("");
  const a =
    period === "Custom"
      ? start
      : dateKey(
          period === "Week"
            ? startOfWeek(now, { weekStartsOn: 1 })
            : period === "Month"
              ? startOfMonth(now)
              : period === "Year"
                ? startOfYear(now)
                : now,
        );
  const b = period === "Custom" ? finish : dateKey(now);
  const length = differenceInCalendarDays(parseISO(b), parseISO(a)) + 1;
  const current = useMemo(
    () => (length > 0 && length <= 3660 ? stats(items, a, b, currency) : null),
    [items, a, b, length, currency],
  );
  const earlier = useMemo(
    () =>
      current
        ? stats(
            items,
            dateKey(addDays(parseISO(a), -length)),
            dateKey(addDays(parseISO(a), -1)),
            currency,
          )
        : null,
    [current, items, a, length, currency],
  );
  function panel(
    s: NonNullable<typeof current>,
    prev: NonNullable<typeof current>,
  ) {
    const days = [...s.bars];
    const max = Math.max(1, ...s.bars.values());
    const measures = (x: typeof s) => ({
      "Task completions": x.finished,
      "On time / due": x.onTime + " / " + x.due,
      "Postponements¹": x.postponed,
      "Habit targets": x.met + " / " + x.eligible,
      "Focus minutes": x.focus,
      "Study minutes": x.study,
      "Workout days": x.workouts,
      "Training minutes": x.training,
      "Mean sleep minutes": x.sleep ?? "—",
      "Net spending": label(x.money.expense, currency),
      "Savings rate":
        x.money.income > 0n
          ? decimal((x.money.net * 10000n) / x.money.income) + "%"
          : "—",
    });
    const rows = measures(s),
      previous = measures(prev);
    const records = filter
      ? stats(items, filter, filter, currency).sources
      : s.sources;
    const goals = active(items, "goal");
    return (
      <>
        <h3>
          {period === "Week"
            ? "Weekly review"
            : period === "Today"
              ? "Daily briefing"
              : "Summary"}{" "}
          · {a} – {b}
        </h3>
        <p>{brief(s)}</p>
        <div className="box my-4">
          <h3>Suggestions</h3>
          {s.due > s.onTime && (
            <p>
              Review missed and outstanding deadlines before scheduling more
              work.
            </p>
          )}
          {s.postponed >= 3 && (
            <p>Try breaking repeatedly postponed tasks into shorter steps.</p>
          )}
          {s.money.expense > prev.money.expense && (
            <p>
              Recorded spending increased by{" "}
              {label(s.money.expense - prev.money.expense, currency)}. Review
              the categories in Wealth.
            </p>
          )}
          {s.eligible > s.met && (
            <p>Check missed habit days and adjust your schedule if needed.</p>
          )}
          <p>Review {goals.length} active goals and choose a next step.</p>
        </div>
        <h3>Recorded activity</h3>
        <p className="help">
          Daily counts of completed tasks, met habits, workouts, study, focus,
          journals, sleep and transactions. Select a day for its records.
        </p>
        <svg
          className="spark"
          viewBox="0 0 620 100"
          role="img"
          aria-label="Activity counts by date"
        >
          <polyline
            points={days
              .map(
                ([, n], i) =>
                  5 +
                  (i * 610) / Math.max(1, days.length - 1) +
                  "," +
                  (95 - (90 * n) / max),
              )
              .join(" ")}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
        </svg>
        <div className="activity-heat">
          {days.map(([k, n]) => (
            <button
              className={"heat" + (n ? Math.ceil((n * 4) / max) : 0)}
              aria-pressed={filter === k}
              key={k}
              title={k + " · " + n}
              aria-label={k + " · " + n}
              onClick={() => drill(k === filter ? "" : k)}
            >
              {k.slice(-2)}
            </button>
          ))}
        </div>
        <div className="db-scroll my-4">
          <table>
            <thead>
              <tr>
                <th>Measure</th>
                <th>Selected</th>
                <th>Previous {length} days</th>
              </tr>
            </thead>
            <tbody>
              {(Object.keys(rows) as (keyof typeof rows)[]).map((k) => (
                <tr key={k}>
                  <th>{k}</th>
                  <td>{rows[k]}</td>
                  <td>{previous[k]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="help">
          ¹ Lifetime count for tasks updated in each period. Financial figures
          use {currency}. Conflicts are excluded.
        </p>
        {goals.map((e) => (
          <button className="db-card" key={e.local.id} onClick={() => open(e)}>
            {e.value.title} · {e.value.progress} / {e.value.target}{" "}
            {e.value.unit}
            <progress value={e.value.progress} max={e.value.target} />
          </button>
        ))}
        <h3>Source records {filter}</h3>
        {filter && <button onClick={() => drill("")}>Clear day</button>}
        <div className="db-grid">
          {records.map((e) => (
            <button
              key={e.local.id}
              className="db-card"
              onClick={() => open(e)}
            >
              {e.value?.title}
              <small>
                {e.value?.kind} · updated {dayLabel(e.value!.updated)}
              </small>
            </button>
          ))}
        </div>
      </>
    );
  }
  return (
    <div className="db">
      <h2>Insights</h2>
      <Filters value={period}>
        {periods.map((p) => (
          <button
            key={p}
            aria-pressed={period === p}
            onClick={() => {
              choose(p);
              drill("");
            }}
          >
            {p}
          </button>
        ))}
      </Filters>
      {period === "Custom" && (
        <div className="db-line">
          <label>
            From
            <input
              type="date"
              value={start}
              onChange={(e) => {
                from(e.target.value);
                drill("");
              }}
            />
          </label>
          <label>
            Through
            <input
              type="date"
              value={finish}
              onChange={(e) => {
                to(e.target.value);
                drill("");
              }}
            />
          </label>
        </div>
      )}
      {current && earlier ? (
        panel(current, earlier)
      ) : (
        <p>Choose an ordered range of up to ten years.</p>
      )}
    </div>
  );
}
