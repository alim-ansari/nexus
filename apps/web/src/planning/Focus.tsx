import { useEffect, useState } from "react";
import { format } from "date-fns";
import { active, clock, elapsed } from "./engine";
import { fresh, type PlanningProps } from "./Plan";
import { LinkField } from "./Fields";
import type { RecordOf } from "../../../../packages/schemas";
export function Focus({ items, commit, actions }: PlanningProps) {
  const sessions = active(items, "focus");
  const current = sessions.filter((e) => !e.value.finished);
  const [now, tick] = useState(Date.now);
  const [mode, setMode] = useState<RecordOf<"focus">["mode"]>("Pomodoro");
  const [duration, setDuration] = useState("25");
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const history = sessions.filter((e) => e.value.finished);
  const totals = new Map<string, number>();
  for (const { value: v } of history) {
    const label =
      items.find((i) => i.local.id === (v.projectId || v.taskId))?.value
        ?.title ?? v.mode;
    totals.set(label, (totals.get(label) ?? 0) + v.elapsed);
  }
  return (
    <div className="grid gap-5">
      {!current.length && (
        <form
          className="box"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const now = Date.now(),
              minutes = Number(duration) || 25;
            const taskId = String(data.get("taskId")) || null;
            const task = active(items, "task").find(
              (t) => t.local.id === taskId,
            );
            commit({
              ...fresh(
                "focus",
                String(data.get("title")).trim() || task?.value.title || mode,
              ),
              started: now,
              runningSince: now,
              mode,
              minutes,
              taskId,
              projectId:
                String(data.get("projectId")) || task?.value.projectId || null,
              remindAt: mode === "Stopwatch" ? null : now + minutes * 60000,
            });
          }}
        >
          <h3>Start a session</h3>
          <div className="fields">
            <label>
              Timer
              <select
                value={mode}
                onChange={(e) => {
                  setMode(e.target.value as typeof mode);
                  setDuration(
                    e.target.value === "Break"
                      ? "5"
                      : e.target.value === "Deep work"
                        ? "60"
                        : "25",
                  );
                }}
              >
                {[
                  "Pomodoro",
                  "Stopwatch",
                  "Countdown",
                  "Deep work",
                  "Break",
                ].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            {mode !== "Stopwatch" && (
              <label>
                Minutes
                <input
                  type="number"
                  min="1"
                  max="1440"
                  required
                  value={duration}
                  onChange={(e) => setDuration(e.target.value)}
                />
              </label>
            )}
            <label>
              Session name
              <input name="title" maxLength={160} placeholder={mode} />
            </label>
            <LinkField items={items} kind="task" />
            <LinkField items={items} kind="project" />
          </div>
          <button className="primary mt-4" disabled={actions.busy}>
            Start timer
          </button>
        </form>
      )}
      {current.map((e) => {
        const v = e.value,
          spent = elapsed(v, now),
          remaining = v.minutes * 60000 - spent,
          watch = v.mode === "Stopwatch",
          done = !watch && remaining <= 0;
        return (
          <section className="box text-center" key={e.local.id}>
            <h3>{v.title}</h3>
            <p>
              {v.mode} ·{" "}
              {done ? "Time is up" : v.runningSince ? "Running" : "Paused"}
            </p>
            <div className="timer">
              {clock(watch ? spent : Math.ceil(remaining / 1000) * 1000)}
            </div>
            <div className="flex justify-center flex-wrap gap-3">
              {!done && (
                <button
                  className="secondary"
                  disabled={actions.busy}
                  onClick={() => {
                    const at = Date.now(),
                      pause = !!v.runningSince;
                    commit(
                      {
                        ...v,
                        runningSince: pause ? null : at,
                        elapsed: elapsed(v, at),
                        remindAt: pause || watch ? null : at + remaining,
                      },
                      e,
                    );
                  }}
                >
                  {v.runningSince ? "Pause" : "Resume"}
                </button>
              )}
              <button
                className="primary"
                disabled={actions.busy}
                onClick={() => {
                  const at = Date.now();
                  commit(
                    {
                      ...v,
                      runningSince: null,
                      finished: at,
                      remindAt: null,
                      elapsed: elapsed(v, at),
                    },
                    e,
                  );
                  if (v.mode === "Pomodoro") {
                    setMode("Break");
                    setDuration("5");
                  }
                }}
              >
                Finish session
              </button>
            </div>
            <button
              className="mx-auto mt-6"
              disabled={actions.busy}
              onClick={() =>
                commit({ ...v, distractions: v.distractions + 1 }, e)
              }
            >
              Log distraction ({v.distractions})
            </button>
          </section>
        );
      })}
      {history.length > 0 && (
        <section className="box">
          <h3>Session history</h3>
          <div className="filters">
            {[...totals].map(([name, ms]) => (
              <small key={name}>
                {name} · {clock(ms)}
              </small>
            ))}
          </div>
          {history.map((e) => (
            <button
              className="slot"
              key={e.local.id}
              onClick={() => actions.open(e)}
            >
              <span>{e.value.title}</span>
              <small>
                {format(e.value.started, "MMM d, HH:mm")} ·{" "}
                {clock(e.value.elapsed)} · {e.value.distractions} distractions
              </small>
            </button>
          ))}
        </section>
      )}
    </div>
  );
}
