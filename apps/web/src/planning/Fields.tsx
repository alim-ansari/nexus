import { useState } from "react";
import { addDays, format, parseISO } from "date-fns";
import type { Item, RecordOf } from "../../../../packages/schemas";
import type { Entry } from "../store";
import { active, dateKey, instant, weekdays, zoneTime } from "./engine";

export function LinkField({
  items,
  kind,
  id,
}: {
  items: Entry[];
  kind: "project" | "goal" | "task";
  id?: string | null;
}) {
  const rows = active(items, kind);
  return (
    <label>
      {kind === "task"
        ? "Linked task"
        : kind === "project"
          ? "Project"
          : "Related goal"}
      <select name={kind + "Id"} defaultValue={id ?? ""}>
        <option value="">None</option>
        {id && !rows.some((e) => e.local.id === id) && (
          <option value={id}>Unavailable · keep link</option>
        )}
        {rows.map((e) => (
          <option key={e.local.id} value={e.local.id}>
            {e.value.title}
          </option>
        ))}
      </select>
    </label>
  );
}

function EventFields({
  value: v,
  items,
}: {
  value: RecordOf<"event">;
  items: Entry[];
}) {
  const [all, setAll] = useState(v.allDay);
  const [repeat, setRepeat] = useState(v.repeat);
  const start = zoneTime(v.start, v.zone),
    end = zoneTime(v.end, v.zone);
  const zones = Array.from(
    new Set([v.zone, "UTC", ...Intl.supportedValuesOf("timeZone")]),
  );
  return (
    <>
      <label className="checkfield">
        <input
          type="checkbox"
          name="all"
          checked={all}
          onChange={(e) => setAll(e.target.checked)}
        />{" "}
        All day
      </label>
      <label>
        Start
        <input
          key={String(all)}
          type={all ? "date" : "datetime-local"}
          required
          name="start"
          defaultValue={all ? start.slice(0, 10) : start}
        />
      </label>
      <label>
        {all ? "Last day" : "End"}
        <input
          key={String(all)}
          type={all ? "date" : "datetime-local"}
          required
          name="end"
          defaultValue={all ? zoneTime(v.end - 1, v.zone).slice(0, 10) : end}
        />
      </label>
      {!all && (
        <label>
          Time zone
          <select name="zone" defaultValue={v.zone}>
            {zones.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
      <label>
        Calendar
        <input
          name="calendar"
          required
          maxLength={40}
          defaultValue={v.calendar}
          list="calendars"
        />
      </label>
      <datalist id="calendars">
        {Array.from(
          new Set([
            "Personal",
            "Work",
            ...active(items, "event").map((e) => e.value.calendar),
          ]),
        ).map((s) => (
          <option key={s}>{s}</option>
        ))}
      </datalist>
      <label>
        Repeat
        <select
          name="eventRepeat"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value as typeof repeat)}
        >
          {["Never", "Daily", "Weekly", "Monthly"].map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      {repeat !== "Never" && (
        <label>
          Repeat through
          <input
            type="date"
            required
            name="until"
            defaultValue={v.until ?? ""}
          />
        </label>
      )}
      <LinkField kind="task" id={v.taskId} items={items} />
      <p className="help full">
        Changes apply to the whole series. Reminder times use your device time
        zone and fire once.
      </p>
    </>
  );
}
export function Fields({ value: v, items }: { value: Item; items: Entry[] }) {
  if (v.kind === "event") return <EventFields value={v} items={items} />;
  if (v.kind === "task")
    return (
      <>
        <LinkField items={items} kind="project" id={v.projectId} />
        <label>
          Estimate (minutes)
          <input
            min="1"
            max="1440"
            type="number"
            name="minutes"
            defaultValue={v.minutes}
          />
        </label>
      </>
    );
  if (v.kind === "focus")
    return (
      <>
        <LinkField kind="task" items={items} id={v.taskId} />
        <LinkField kind="project" items={items} id={v.projectId} />
      </>
    );
  if (v.kind === "note" || v.kind === "inbox") return null;
  return (
    <>
      {(v.kind === "habit" || v.kind === "project") && (
        <LinkField kind="goal" items={items} id={v.goalId} />
      )}
      {(v.kind === "goal" || v.kind === "project") && (
        <>
          <label>
            Deadline
            <input type="date" name="due" defaultValue={v.due ?? ""} />
          </label>
          <details className="full">
            <summary>
              {v.kind === "project" ? "Milestones & resources" : "Milestones"} (
              {v.milestones.length})
            </summary>
            <label className="full">
              Milestones · one per line, prefix finished ones with [x]
              <textarea
                name="milestones"
                defaultValue={v.milestones
                  .map((m) => (m.done ? "[x] " : "") + m.name)
                  .join("\n")}
              />
            </label>
            {v.kind === "project" && (
              <label className="full">
                Resources
                <textarea
                  name="resources"
                  maxLength={4000}
                  defaultValue={v.resources}
                />
              </label>
            )}
          </details>
        </>
      )}
      {(v.kind === "goal" || v.kind === "habit") && (
        <>
          <label>
            Target
            <input
              type="number"
              name="target"
              min="0"
              step="any"
              required
              defaultValue={v.target}
            />
          </label>
          <label>
            Unit
            <input name="unit" required maxLength={32} defaultValue={v.unit} />
          </label>
        </>
      )}
      {v.kind === "goal" && (
        <>
          <label>
            Current progress
            <input
              name="progress"
              type="number"
              step="any"
              min="0"
              required
              defaultValue={v.progress}
            />
          </label>
          <label>
            Review date
            <input type="date" name="review" defaultValue={v.review ?? ""} />
          </label>
          <details className="full">
            <summary>Progress history ({v.log.length})</summary>
            {v.log.map((p, i) => (
              <p key={i}>
                {format(p.at, "PPp")} · {p.value} {v.unit}
              </p>
            ))}
          </details>
        </>
      )}
      {v.kind === "habit" && (
        <>
          <label>
            Start date
            <input
              type="date"
              name="startDay"
              required
              defaultValue={v.startDay}
            />
          </label>
          <label>
            Direction
            <select
              name="direction"
              defaultValue={v.reduce ? "reduce" : "build"}
            >
              <option value="build">Reach at least</option>
              <option value="reduce">Stay at or below</option>
            </select>
          </label>
        </>
      )}
      {(v.kind === "habit" || v.kind === "routine") && (
        <fieldset className="full">
          <legend>Scheduled days</legend>
          <div className="days">
            {weekdays.map((name, i) => (
              <label key={name}>
                <input
                  type="checkbox"
                  name="days"
                  value={i}
                  defaultChecked={v.days.includes(i)}
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      {v.kind === "routine" && <RoutineFields items={items} ids={v.habitIds} />}
    </>
  );
}
function RoutineFields({ items, ids }: { items: Entry[]; ids: string[] }) {
  const [order, set] = useState(ids);
  const habits = active(items, "habit");
  return (
    <fieldset className="full">
      <legend>Habits in order</legend>
      {order.map((id, i) => (
        <div className="flex items-center gap-2 my-2" key={id}>
          <input type="hidden" name="habitIds" value={id} />
          <span>
            {i + 1}.{" "}
            {habits.find((e) => e.local.id === id)?.value.title ??
              "Unavailable habit"}
          </span>
          <button
            className="secondary ml-auto"
            type="button"
            onClick={() => set(order.filter((h) => h !== id))}
          >
            Remove
          </button>
        </div>
      ))}
      <select
        aria-label="Add habit"
        value=""
        onChange={(e) => set([...order, e.target.value])}
      >
        <option value="" disabled>
          Add a habit…
        </option>
        {habits
          .filter((e) => !order.includes(e.local.id))
          .map((e) => (
            <option key={e.local.id} value={e.local.id}>
              {e.value.title}
            </option>
          ))}
      </select>
    </fieldset>
  );
}
export function planningData(v: Item, f: FormData) {
  const get = (k: string) => String(f.get(k) ?? "");
  const projectId = get("projectId") || null,
    goalId = get("goalId") || null,
    taskId = get("taskId") || null;
  const days = f.getAll("days").map(Number);
  const target = Number(get("target")),
    unit = get("unit");
  const milestones = get("milestones")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => ({
      done: s.startsWith("[x]"),
      name: s.replace(/^\[x\]\s*/, ""),
    }));
  const due = get("due") || null;
  switch (v.kind) {
    case "task":
      return { projectId, minutes: Number(get("minutes")) || undefined };
    case "focus":
      return { taskId, projectId };
    case "project":
      return { goalId, due, milestones, resources: get("resources") };
    case "goal": {
      const progress = Number(get("progress"));
      return {
        target,
        progress,
        unit,
        due,
        milestones,
        review: get("review") || null,
        log:
          progress === v.progress
            ? v.log
            : [...v.log, { at: Date.now(), value: progress }],
      };
    }
    case "habit":
      return {
        goalId,
        days,
        target,
        unit,
        startDay: get("startDay"),
        reduce: get("direction") === "reduce",
      };
    case "routine":
      return { days, habitIds: f.getAll("habitIds") };
    case "event": {
      const allDay = f.has("all"),
        zone = allDay ? "UTC" : get("zone");
      const start = instant(get("start") + (allDay ? "T00:00" : ""), zone);
      const end = instant(
        allDay
          ? dateKey(addDays(parseISO(get("end")), 1)) + "T00:00"
          : get("end"),
        zone,
      );
      const until = get("until") || null;
      if (until && until < get("start").slice(0, 10))
        throw Error("Repeat end cannot be before the start.");
      return {
        taskId,
        allDay,
        start,
        end,
        zone,
        until,
        repeat: get("eventRepeat"),
        calendar: get("calendar"),
      };
    }
    default:
      return {};
  }
}
