import {
  Activity,
  Dumbbell,
  Droplets,
  Moon,
  Apple,
  HeartPulse,
  Plus,
  ArrowUpRight,
  BriefcaseBusiness,
  MoonStar,
  House,
} from "lucide-react";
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
  const Icon = {
    body: HeartPulse,
    career: BriefcaseBusiness,
    deen: MoonStar,
    life: House,
  }[area];
  const [date, set] = useState(dateKey(Date.now()));
  const dbs = active(items, "database");
  const rows = active(items, "row").filter((r) => !r.value.template);
  const counts = new Map<string, number>();
  for (const {
    value: { databaseId },
  } of rows)
    counts.set(databaseId, (counts.get(databaseId) ?? 0) + 1);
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
    <div className="db area">
      <div className="area-head">
        <h2>{names[area]}</h2>
        {area === "body" && (
          <label>
            Log date
            <input
              type="date"
              value={date}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        )}
      </div>
      {area === "body" && (
        <>
          <div className="metrics box">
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
            }).map(([k, v], i) => {
              const Metric = [Dumbbell, Activity, Moon, Droplets, Apple][i];
              return (
                <div key={k}>
                  {Metric && <Metric size={18} />}
                  <small>{k}</small>
                  <strong>{Number(v.toFixed(2))}</strong>
                </div>
              );
            })}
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
      <h3 className="mt-5">Trackers</h3>
      <div className="db-grid trackers">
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
                <span className="tracker-icon">
                  <Icon size={18} />
                  <ArrowUpRight size={16} />
                </span>
                <strong>{x.value.title}</strong>
                <small>
                  {counts.get(x.local.id) === 1
                    ? "1 entry"
                    : (counts.get(x.local.id) ?? 0) + " entries"}
                </small>
              </button>
            ))
          ) : (
            <button
              key={spec.title}
              className="db-card"
              onClick={() => create(build(area, spec))}
            >
              <span className="tracker-icon">
                <Icon size={18} />
                <Plus size={16} />
              </span>
              <strong>{spec.title}</strong>
              <small>Set up tracker</small>
            </button>
          );
        })}
      </div>
    </div>
  );
}
