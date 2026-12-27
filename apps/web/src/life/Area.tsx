import { useState } from "react";
import type { Entry } from "../store";
import { active, dateKey } from "../planning/engine";
import { names } from "../productivity/engine";
import {
  build,
  catalogs,
  preset,
  read,
  sleepMinutes,
  type Area,
} from "./catalog";
import type { Database } from "../databases/engine";
export default function AreaPage({
  area,
  items,
  open,
  create,
}: {
  area: Area;
  items: Entry[];
  open: (e: Entry) => void;
  create: (d: Database) => void;
}) {
  const [date, set] = useState(dateKey(Date.now()));
  const dbs = active(items, "database");
  const rows = active(items, "row").filter((r) => !r.value.template);
  function records(title: string) {
    return dbs
      .filter((x) => x.value.preset === "body/" + title)
      .flatMap((x) =>
        rows
          .filter((r) => r.value.databaseId === x.local.id)
          .map((r) => ({
            row: r,
            db: x.value,
            get: (k: string) => read(x.value, r.value, k),
          })),
      );
  }
  const daily = (title: string) =>
    records(title).filter((r) => r.get("Date") === date);
  const sum = (title: string, k: string) =>
    daily(title).reduce((n, r) => n + Number(r.get(k) ?? 0), 0);
  const sleep = records("Sleep").filter((r) =>
    String(r.get("Wake time")).startsWith(date),
  );
  const workouts = records("Workouts").sort((a, b) =>
    String(b.get("Date")).localeCompare(String(a.get("Date"))),
  );
  const volume = (r: (typeof workouts)[number]) =>
    Number(r.get("Sets") ?? 1) *
    Number(r.get("Reps") ?? 0) *
    Number(r.get("Load kg") ?? 0);
  const sleepLog = records("Sleep")
    .filter((r) => !r.get("Nap"))
    .sort((a, b) =>
      String(b.get("Wake time")).localeCompare(String(a.get("Wake time"))),
    )
    .slice(0, 7);
  const minutes = sleepLog.map((x) => sleepMinutes(x.db, x.row.value));
  return (
    <div className="db">
      <h2>{names[area]}</h2>
      {area === "body" && (
        <>
          <div className="db-line">
            <label>
              Log date
              <input
                type="date"
                value={date}
                onChange={(e) => set(e.target.value)}
              />
            </label>
          </div>
          <div className="db-grid">
            {Object.entries({
              "Training volume · kg": workouts
                .filter((r) => r.get("Date") === date)
                .reduce((s, r) => s + volume(r), 0),
              "Activity · min":
                sum("Workouts", "Duration") + sum("Yoga", "Duration"),
              "Sleep · min": sleep.reduce(
                (n, r) => n + sleepMinutes(r.db, r.row.value),
                0,
              ),
              "Water · ml": sum("Hydration", "Water ml"),
              ...Object.fromEntries(
                ["Calories", "Protein g", "Carbs g", "Fat g", "Fibre g"].map(
                  (k) => [k, sum("Meals", k)],
                ),
              ),
            }).map(([k, v]) => (
              <div key={k} className="db-card">
                <small>{k}</small>
                <strong>{Number(v.toFixed(2))}</strong>
              </div>
            ))}
          </div>
          <p className="help">
            Totals use recorded entries. Enter nutrients for the full meal.
            Sleep is grouped by wake date.
          </p>
          {minutes.length > 0 && (
            <p>
              Last {minutes.length} sleeps excluding naps · average{" "}
              {Math.round(minutes.reduce((a, b) => a + b) / minutes.length)} min
              · duration range {Math.min(...minutes)}–{Math.max(...minutes)} min
            </p>
          )}
          {workouts.length > 0 && (
            <details>
              <summary>Exercise history and personal records</summary>
              {[...new Set(workouts.map((w) => w.row.value.title))].map((t) => {
                const history = workouts.filter((w) => w.row.value.title === t);
                return (
                  <div className="db-card" key={t}>
                    <strong>{t}</strong>
                    <small>
                      Best load{" "}
                      {Math.max(
                        ...history.map((w) => Number(w.get("Load kg") ?? 0)),
                      )}{" "}
                      kg · Best reps{" "}
                      {Math.max(
                        ...history.map((w) => Number(w.get("Reps") ?? 0)),
                      )}
                    </small>
                    {history.map((w) => (
                      <button key={w.row.local.id} onClick={() => open(w.row)}>
                        {String(w.get("Date"))} · {volume(w)} kg volume
                      </button>
                    ))}
                  </div>
                );
              })}
            </details>
          )}
        </>
      )}
      {area === "deen" && (
        <p>
          Enter prayer times and study references manually. Use Settings to hide
          this section at any time.
        </p>
      )}
      <p className="help">
        Choose a tracker to set up its fields or open an existing one. Use
        record templates for repeated entries.
      </p>
      <div className="db-grid">
        {catalogs[area].map((spec) => {
          const instances = dbs.filter(
            (d) => d.value.preset === preset(area, spec.title),
          );
          return instances.length ? (
            instances.map((x) => (
              <button
                className="db-card"
                key={x.local.id}
                onClick={() => open(x)}
              >
                <strong>{x.value.title}</strong>
                <small>
                  {rows.filter((r) => r.value.databaseId === x.local.id).length}{" "}
                  entries
                </small>
              </button>
            ))
          ) : (
            <button
              key={spec.title}
              className="db-card"
              onClick={() => create(build(area, spec))}
            >
              <strong>{spec.title}</strong>
              <small>Set up tracker</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
