import { useState } from "react";
import {
  addDays,
  addMonths,
  format,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import {
  dates,
  layouts,
  numeric,
  validateCells,
  type SavedView,
} from "../../../../packages/schemas/collections";
import { total } from "../../../../packages/schemas/formula";
import { dateKey, weekdays } from "../planning/engine";
import {
  checked,
  display,
  selectRows,
  shown,
  type Database,
  type RecordEntry,
} from "./engine";

type Props = {
  db: Database;
  rows: RecordEntry[];
  all: RecordEntry[];
  open: (e: RecordEntry) => void;
  save: (db: Database) => void;
  move: (r: RecordEntry, cells: RecordEntry["value"]["cells"]) => void;
  v: SavedView;
  set: (v: SavedView) => void;
};
function groupBy(rows: RecordEntry[], key: (r: RecordEntry) => string) {
  const groups = new Map<string, RecordEntry[]>();
  for (const r of rows) {
    const k = key(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(r);
  }
  return groups;
}
export function Views({ db, rows, all, open, save, move, v, set }: Props) {
  const [month, jump] = useState(() => startOfMonth(new Date()));
  const [error, report] = useState("");
  const fields = db.fields.filter((f) => !f.retired);
  const visible = fields.filter((f) => !v.hidden.includes(f.id));
  const numbers = fields.filter((f) => numeric.includes(f.type));
  const days = fields.filter((f) => dates.includes(f.type));
  const board = v.layout === "Kanban";
  const group =
    fields.find((f) => f.id === v.group) ??
    (board
      ? fields.find((f) => ["Single select", "Status"].includes(f.type))
      : undefined);
  const date = days.find((f) => f.id === v.date) ?? days[0];
  const measure = numbers.find((f) => f.id === v.measure) ?? numbers[0];
  const get = display(fields, all);
  const filtered = selectRows(rows, fields, v, get);
  const groups = groupBy(filtered, (e) =>
    group ? get(e.value, group) : "All records",
  );
  if (board && group)
    for (const x of group.options) if (!groups.has(x)) groups.set(x, []);
  const aggregate = (list: RecordEntry[]) =>
    total(
      list.map((e) => (measure ? get(e.value, measure) : "")),
      measure ? v.aggregate : "Count",
    );
  function patch(p: Partial<SavedView>) {
    set({ ...v, ...p });
    report("");
  }
  function saveViews(views: SavedView[], next: SavedView) {
    try {
      save(checked({ ...db, views }));
      set(next);
      report("");
    } catch (e) {
      report((e as Error).message);
    }
  }
  function choice(
    label: string,
    k: "sort" | "group" | "date" | "filterBy" | "measure",
    placeholder: string,
    list = fields,
  ) {
    return (
      <label>
        {label}
        <select
          value={v[k] ?? ""}
          onChange={(e) => patch({ [k]: e.target.value || null })}
        >
          <option value="">{placeholder}</option>
          {list.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const title = (r: RecordEntry) => (
    <button className="db-link" key={r.local.id} onClick={() => open(r)}>
      {r.value.title}
    </button>
  );
  function content(list: RecordEntry[]) {
    if (v.layout === "Table")
      return (
        <div className="db-scroll">
          <table>
            <thead>
              <tr>
                <th>Title</th>
                {visible.map((f) => (
                  <th key={f.id}>{f.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.local.id}>
                  <td>{title(r)}</td>
                  {visible.map((f) => (
                    <td key={f.id}>{shown(get(r.value, f), f)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    return (
      <div className={v.layout === "Gallery" ? "db-grid" : ""}>
        {list.map((r) => (
          <div
            className={"db-card " + (v.layout === "List" ? "db-line" : "")}
            key={r.local.id}
          >
            {title(r)}
            {visible.map((f) => (
              <div key={f.id}>
                <small>{f.name} </small>
                {shown(get(r.value, f), f)}
              </div>
            ))}
            {board &&
              group &&
              ["Single select", "Status"].includes(group.type) && (
                <select
                  aria-label={"Move " + r.value.title}
                  value={get(r.value, group)}
                  onChange={(e) => {
                    const cells = {
                      ...r.value.cells,
                      [group.id]: e.target.value,
                    };
                    try {
                      validateCells(fields, cells);
                      move(r, cells);
                      report("");
                    } catch (err) {
                      report((err as Error).message);
                    }
                  }}
                >
                  <option value="">Unassigned</option>
                  {group.options.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              )}
          </div>
        ))}
      </div>
    );
  }
  function schedule(list: RecordEntry[]) {
    if (!date) return <p>Add a date field to schedule records.</p>;
    const byDay = groupBy(list, (r) => get(r.value, date).slice(0, 10));
    if (v.layout === "Timeline")
      return (
        <div className="db-timeline">
          {[...byDay]
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([day, entries]) => (
              <section key={day}>
                <h3>{day || "Unscheduled"}</h3>
                {content(entries)}
              </section>
            ))}
        </div>
      );
    return (
      <>
        <div className="db-line">
          <button onClick={() => jump(addMonths(month, -1))}>
            Previous month
          </button>
          <h3>{format(month, "MMMM yyyy")}</h3>
          <button onClick={() => jump(addMonths(month, 1))}>Next month</button>
        </div>
        <div className="db-scroll">
          <div className="db-calendar">
            {weekdays.map((d) => (
              <strong key={d}>{d}</strong>
            ))}
            {Array.from({ length: 42 }, (_, i) => {
              const d = addDays(startOfWeek(month), i),
                key = dateKey(d);
              return (
                <div
                  key={key}
                  className={key === dateKey(Date.now()) ? "active" : ""}
                >
                  <small>{format(d, "MMM d")}</small>
                  {byDay.get(key)?.map(title)}
                </div>
              );
            })}
          </div>
        </div>
        {byDay.has("") && <div>Unscheduled {byDay.get("")!.map(title)}</div>}
      </>
    );
  }
  const chart = [...groups].map(
    ([name, list]) => [name, aggregate(list)] as const,
  );
  const max =
    chart.reduce((n, [, val]) => Math.max(n, Math.abs(Number(val)) || 0), 0) ||
    1;
  const saved = db.views.find((s) => s.id === v.id);
  return (
    <>
      <div className="filters">
        {db.views.map((s) => (
          <button
            key={s.id}
            aria-pressed={s.id === v.id}
            onClick={() => set(s)}
          >
            {s.name}
          </button>
        ))}
      </div>
      <div className="db-line">
        <label>
          Layout
          <select
            value={v.layout}
            onChange={(e) =>
              patch({ layout: e.target.value as SavedView["layout"] })
            }
          >
            {layouts.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Filter
          <input
            type="search"
            placeholder="Contains…"
            maxLength={160}
            value={v.filter}
            onChange={(e) => patch({ filter: e.target.value })}
          />
        </label>
        {choice("Group by", "group", board ? "Automatic" : "None")}
      </div>
      <details className="db-options">
        <summary>View settings</summary>
        <div className="db-line">
          {choice("Filter in", "filterBy", "All fields")}
          {choice("Sort by", "sort", "Title")}
          <label>
            <input
              type="checkbox"
              checked={v.descending}
              onChange={() => patch({ descending: !v.descending })}
            />{" "}
            Descending
          </label>
          {choice("Schedule by", "date", "First date", days)}
          {choice("Measure", "measure", "First number", numbers)}
          <label>
            Calculation
            <select
              value={v.aggregate}
              onChange={(e) =>
                patch({ aggregate: e.target.value as SavedView["aggregate"] })
              }
            >
              {["Count", "Sum", "Average", "Minimum", "Maximum"].map((x) => (
                <option disabled={x !== "Count" && !measure} key={x}>
                  {x}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="db-line">
          Visible fields{" "}
          {fields.map((f) => (
            <label key={f.id}>
              <input
                type="checkbox"
                checked={!v.hidden.includes(f.id)}
                onChange={(e) =>
                  patch({
                    hidden: e.target.checked
                      ? v.hidden.filter((id) => id !== f.id)
                      : [...v.hidden, f.id],
                  })
                }
              />{" "}
              {f.name}
            </label>
          ))}
        </div>
        <div className="db-line">
          <label>
            View name
            <input
              maxLength={60}
              value={v.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          <button
            className="secondary"
            onClick={() => {
              const next = { ...v, id: crypto.randomUUID() };
              saveViews([...db.views, next], next);
            }}
          >
            Save as new view
          </button>
          {saved && (
            <>
              <button
                onClick={() =>
                  saveViews(
                    db.views.map((x) => (x === saved ? v : x)),
                    v,
                  )
                }
              >
                Update view
              </button>
              <button
                onClick={() =>
                  saveViews([v, ...db.views.filter((x) => x !== saved)], v)
                }
              >
                Make default
              </button>
              {db.views.length > 1 && (
                <button
                  onClick={() => {
                    const remaining = db.views.filter((x) => x !== saved);
                    if (confirm("Remove this saved view?"))
                      saveViews(remaining, remaining[0]);
                  }}
                >
                  Delete view
                </button>
              )}
            </>
          )}
        </div>
      </details>
      {error && <p role="alert">{error}</p>}
      <p className="help">
        {filtered.length} records
        {measure && v.aggregate !== "Count"
          ? " · " +
            v.aggregate +
            " of " +
            measure.name +
            " " +
            shown(aggregate(filtered), measure)
          : ""}
      </p>
      {v.layout === "Chart" ? (
        <div className="box">
          {chart.map(([key, val]) => (
            <div key={key}>
              <strong>
                {key || "Unassigned"} · {val}
              </strong>
              <progress
                aria-label={key || "Unassigned"}
                value={Math.abs(Number(val)) || 0}
                max={max}
              />
            </div>
          ))}
          <small>
            Bars show magnitude. Group by a field to compare categories.
          </small>
        </div>
      ) : board && !group ? (
        <p>Choose a grouping field or add a Status field.</p>
      ) : (
        <div className={board ? "db-board" : ""}>
          {[
            ...(groups.size
              ? groups
              : new Map<string, RecordEntry[]>([["", []]])),
          ].map(([key, list]) => (
            <section key={key}>
              {group && (
                <h3>
                  {key || "Unassigned"} · {aggregate(list)}
                </h3>
              )}
              {v.layout === "Calendar" || v.layout === "Timeline"
                ? schedule(list)
                : content(list)}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
