import { Wallet } from "lucide-react";
import { Database, Table2 } from "lucide-react";
import {
  Library,
  BookHeart,
  GraduationCap,
  Layers3,
  BookOpen,
  Lightbulb,
  Compass,
} from "lucide-react";
import {
  CalendarDays,
  Folder,
  Target,
  Repeat,
  Timer,
  ListChecks,
} from "lucide-react";
import { useState, useDeferredValue, useMemo } from "react";
import {
  ArrowRight,
  Bell,
  Check,
  Circle,
  Inbox,
  NotebookPen,
  Plus,
  Repeat2,
  Search,
  SquareCheckBig,
  X,
  Clock3,
  SlidersHorizontal,
} from "lucide-react";
import { active, schedule, success } from "../planning/engine";
import { addDays, startOfDay, format, parseISO } from "date-fns";
import type { Entry } from "../store";
import {
  day,
  groups,
  labels,
  matches,
  names,
  reminders,
  tasks,
  when,
  type Group,
  type Kind,
  type View,
} from "./engine";
export type Actions = {
  open: (e: Entry) => void;
  add: (k: Kind) => void;
  go: (v: View) => void;
  toggle: (e: Entry) => void;
  alarm: (e: Entry, ms: number | null) => void;
  busy: boolean;
  now: number;
};
const icons = {
  database: Database,
  finance: Wallet,
  activity: Clock3,
  rule: Repeat,
  row: Table2,
  article: Library,
  journal: BookHeart,
  course: GraduationCap,
  flashcard: Layers3,
  book: BookOpen,
  idea: Lightbulb,
  principle: Compass,
  event: CalendarDays,
  project: Folder,
  goal: Target,
  habit: Repeat,
  routine: ListChecks,
  focus: Timer,
  task: SquareCheckBig,
  note: NotebookPen,
  inbox: Inbox,
  reminders: Bell,
};
export function Rows({
  entries,
  actions,
  alerts = false,
}: {
  entries: Entry[];
  actions: Actions;
  alerts?: boolean;
}) {
  const { open, toggle, now, busy, alarm } = actions;
  const [limit, more] = useState(80);
  return (
    <div className="rows">
      {entries.slice(0, limit).map((e) => {
        const n = e.value,
          task = n?.kind === "task" ? n : null,
          Icon = icons[n?.kind ?? "inbox"];
        const overdue = task?.due && !task.completed && task.due < day(now);
        return (
          <div className="line" key={e.local.id}>
            {task && !e.remote && !task.archived ? (
              <button
                className="tick"
                aria-label={
                  (task.completed ? "Reopen " : "Complete ") + task.title
                }
                disabled={busy}
                onClick={() => toggle(e)}
              >
                {task.completed ? <Check /> : <Circle />}
              </button>
            ) : (
              <Icon size={19} aria-hidden />
            )}
            <button className="item" onClick={() => open(e)}>
              {e.remote && <strong>Conflict · Review versions</strong>}
              <span className={task?.completed ? "title done" : "title"}>
                {n?.title ?? "Deleted locally"}
              </span>
              {n?.kind !== "flashcard" && n?.body && (
                <span className="preview">{n.body}</span>
              )}
              {n && (
                <small className="meta">
                  {n.archived && <span>Archived</span>}
                  {task ? (
                    <>
                      {task.priority !== "Normal" && (
                        <span
                          className={task.priority === "High" ? "danger" : ""}
                        >
                          {task.priority} priority
                        </span>
                      )}
                      {task.completed ? (
                        <span>Completed {when(task.completed)}</span>
                      ) : (
                        <span className={overdue ? "danger" : ""}>
                          {task.due
                            ? (overdue ? "Overdue · " : "Due ") +
                              format(parseISO(task.due), "MMM d, yyyy")
                            : "Unscheduled"}
                        </span>
                      )}
                      {task.repeat !== "Never" && (
                        <span>
                          <Repeat2 size={13} />
                          {task.repeat}
                        </span>
                      )}
                    </>
                  ) : (
                    <span>{format(n.updated, "MMM d · h:mm a")}</span>
                  )}
                  {n.remindAt && !task?.completed && (
                    <span className={n.remindAt <= now ? "danger" : ""}>
                      <Bell size={13} />
                      {when(n.remindAt)}
                    </span>
                  )}
                  {n.tags.map((t) => (
                    <span key={t}>#{t}</span>
                  ))}
                </small>
              )}
            </button>
            {alerts && (
              <div className="flex gap-1">
                <button
                  disabled={busy}
                  title="Snooze for 10 minutes"
                  aria-label="Snooze for 10 minutes"
                  className="icon"
                  onClick={() => alarm(e, Date.now() + 600000)}
                >
                  <Clock3 size={17} />
                </button>
                <button
                  disabled={busy}
                  title="Dismiss reminder"
                  aria-label="Dismiss reminder"
                  className="icon"
                  onClick={() => alarm(e, null)}
                >
                  <X size={17} />
                </button>
              </div>
            )}
          </div>
        );
      })}
      {entries.length > limit && (
        <button className="secondary" onClick={() => more(limit + 80)}>
          Show more · {entries.length - limit} remaining
        </button>
      )}
    </div>
  );
}
type ListProps = { items: Entry[]; actions: Actions };
export function SearchPanel({
  saved,
  recent,
  persist,
  ask,
  items,
  actions,
}: {
  items: Entry[];
  actions: Actions;
  ask: (q: string) => void;
  saved: string[];
  recent: string[];
  persist: (saved: string[], recent: string[]) => void;
}) {
  const [q, setQ] = useState("");
  const [scope, setScope] = useState<
    Kind | "database" | "row" | "finance" | "activity" | "rule" | "all"
  >("all");
  const [on, setOn] = useState("");
  const [cursor, move] = useState(0);
  const deferred = useDeferredValue(q);
  const found = useMemo(() => {
    const results = items.filter(
      (e) => !on || (e.value && day(e.value.updated) === on),
    );
    const direct = results.filter((e) => matches(e, deferred, scope));
    if (direct.length || deferred.length < 3 || deferred.startsWith("#"))
      return direct;
    return results.filter((e) => {
      if (!e.value || (scope !== "all" && scope !== e.value.kind)) return false;
      let pos = 0;
      for (const c of deferred.toLowerCase()) {
        pos = e.value.title.toLowerCase().indexOf(c, pos) + 1;
        if (!pos) return false;
      }
      return true;
    });
  }, [items, deferred, scope, on]);
  function open(e: Entry) {
    if (q.trim())
      persist(
        saved,
        [q.trim(), ...recent.filter((x) => x !== q.trim())].slice(0, 8),
      );
    actions.open(e);
  }
  return (
    <>
      <div className="input flex gap-2 items-center">
        <Search size={17} />
        <input
          autoFocus
          aria-label="Search workspace"
          maxLength={160}
          placeholder="Search titles, text, #tags or dates"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            move(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              move(
                Math.max(
                  0,
                  Math.min(
                    found.length - 1,
                    cursor + (e.key === "ArrowDown" ? 1 : -1),
                  ),
                ),
              );
            }
            if (e.key === "Enter" && deferred === q && found.length)
              open(found[cursor] ?? found[0]);
          }}
        />
      </div>
      <div className="db db-line">
        <label>
          Modified on
          <input
            type="date"
            value={on}
            onChange={(e) => {
              setOn(e.target.value);
              move(0);
            }}
          />
        </label>
        <button
          disabled={!q.trim()}
          onClick={() =>
            persist(
              saved.includes(q.trim())
                ? saved.filter((x) => x !== q.trim())
                : [q.trim(), ...saved].slice(0, 20),
              recent,
            )
          }
        >
          {saved.includes(q.trim()) ? "Remove saved search" : "Save search"}
        </button>
        <button className="secondary" onClick={() => ask(q)}>
          Ask assistant
        </button>
      </div>
      {!q && saved.length + recent.length > 0 && (
        <div className="filters">
          {[...new Set([...saved, ...recent])].map((v) => (
            <button key={v} onClick={() => setQ(v)}>
              {saved.includes(v) ? "★ " : ""}
              {v}
            </button>
          ))}
          <button onClick={() => persist(saved, [])}>Clear recent</button>
        </div>
      )}
      {found[cursor] && q && (
        <p aria-live="polite">
          Enter opens {found[cursor].value?.title} · Use ↑ ↓ to choose
        </p>
      )}
      <div className="filters">
        {(
          [
            "all",
            "task",
            "note",
            "inbox",
            "event",
            "project",
            "goal",
            "habit",
            "routine",
            "focus",
            "journal",
            "article",
            "course",
            "book",
            "flashcard",
            "idea",
            "principle",
            "database",
            "finance",
            "activity",
            "rule",
            "row",
          ] as const
        ).map((k) => (
          <button
            key={k}
            aria-pressed={scope === k}
            onClick={() => {
              setScope(k);
              move(0);
            }}
          >
            {k === "all" ? "All" : names[k]}
          </button>
        ))}
      </div>
      <p className="help">
        {q || scope !== "all" ? found.length + " results" : "Recently updated"}{" "}
        · Includes archived items
      </p>
      <Rows entries={found} actions={{ ...actions, open }} />
    </>
  );
}
export function Collection({
  view,
  items,
  actions,
}: { view: Exclude<View, "home" | "settings"> } & ListProps) {
  const [group, setGroup] = useState<Group>("Open");
  const [q, setQ] = useState("");
  const addable = view === "inbox" || view === "note" || view === "task";
  const filtered =
    view === "task"
      ? tasks(items, group, actions.now)
      : view === "reminders"
        ? reminders(items)
        : items.filter((e) =>
            view === "conflicts"
              ? e.remote
              : view === "archive"
                ? e.value?.archived
                : e.value?.kind === view && !e.value.archived && !e.remote,
          );
  const results = q ? filtered.filter((e) => matches(e, q)) : filtered;
  return (
    <>
      <div className="flex justify-between items-center gap-2 mb-5">
        <h2>{names[view]}</h2>
        {addable && (
          <button className="primary" onClick={() => actions.add(view)}>
            <Plus size={17} />
            New {labels[view]}
          </button>
        )}
      </div>
      {view === "inbox" && (
        <p className="sub">
          Capture now. Open an item to turn it into a task or a private note.
        </p>
      )}
      {view === "reminders" && (
        <p className="sub">
          Times are local to this device. Snooze for 10 minutes or dismiss a
          reminder. Alerts require an open, unlocked workspace.
        </p>
      )}
      {view === "task" && (
        <div className="filters">
          {groups.map((g) => (
            <button
              key={g}
              aria-pressed={g === group}
              onClick={() => setGroup(g)}
            >
              {g}
            </button>
          ))}
        </div>
      )}
      {(filtered.length > 0 || q) && (
        <div className="input flex gap-2 items-center mb-5">
          <Search size={17} />
          <input
            aria-label="Filter items"
            placeholder="Filter by name, details or #tag"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      )}
      {results.length ? (
        <div className="box listbox">
          <Rows
            actions={actions}
            entries={results}
            alerts={view === "reminders"}
          />
        </div>
      ) : (
        <div className="empty">
          <Check size={34} />
          <h3>
            {q
              ? "No matching items"
              : view === "task"
                ? "No tasks in this view"
                : view === "note"
                  ? "Your notebook is empty"
                  : view === "reminders"
                    ? "No pending reminders"
                    : view === "conflicts"
                      ? "All conflicts resolved"
                      : view === "archive"
                        ? "Nothing archived"
                        : "Your inbox is clear"}
          </h3>
        </div>
      )}
    </>
  );
}
const widgets = ["task", "reminders", "inbox", "note"] as const;
type Widget = (typeof widgets)[number];
export function Home({ items, actions, owner }: ListProps & { owner: string }) {
  const { now, go, add } = actions;
  const [config, setConfig] = useState(false);
  const key = "layout-" + owner;
  const [visible, setVisible] = useState<Widget[]>(() => {
    const saved = localStorage.getItem(key);
    return saved === null
      ? [...widgets]
      : Array.from(
          new Set(
            saved
              .split(",")
              .filter((w): w is Widget => widgets.some((id) => id === w)),
          ),
        );
  });
  const hour = new Date(now).getHours();
  const open = tasks(items, "Open", now);
  const urgent = open.filter(
    (e) => e.value?.kind === "task" && e.value.due && e.value.due <= day(now),
  );
  const pending = reminders(items);
  const date = startOfDay(now);
  const agenda = schedule(items, +date, +addDays(date, 1)).filter(
    (s) => s.end > now,
  );
  const habits = active(items, "habit").filter(
    (h) => h.value.days.includes(date.getDay()) && h.value.startDay <= day(now),
  );
  const finished = habits.filter((h) => success(h.value, day(now))).length;
  const lists = {
    task: open,
    reminders: pending,
    inbox: items.filter(
      (e) => e.value?.kind === "inbox" && !e.value.archived && !e.remote,
    ),
    note: items.filter(
      (e) => e.value?.kind === "note" && !e.value.archived && !e.remote,
    ),
  };
  return (
    <>
      <div className="welcome">
        <p>
          {format(now, "EEEE, MMMM d")} · {format(now, "h:mm a")}
        </p>
        <h2>
          Good {hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening"}
        </h2>
        <p>
          {urgent.length
            ? urgent.length +
              (urgent.length === 1 ? " task is" : " tasks are") +
              " due today or overdue."
            : "No tasks due today or overdue."}
        </p>
      </div>
      <div className="launch">
        {(["task", "note", "inbox"] as const).map((k) => {
          const Icon = icons[k];
          return (
            <button key={k} onClick={() => add(k)}>
              <Icon size={18} />
              New {labels[k]}
            </button>
          );
        })}
        <button
          className="icon"
          aria-label="Customize dashboard"
          title="Customize dashboard"
          aria-expanded={config}
          onClick={() => setConfig(!config)}
        >
          <SlidersHorizontal size={18} />
        </button>
      </div>
      {config && (
        <>
          <p className="help">
            Choose widgets in display order. Hide and reselect a widget to move
            it to the end.
          </p>
          <div className="filters">
            {widgets.map((w) => (
              <button
                key={w}
                aria-pressed={visible.includes(w)}
                onClick={() => {
                  const next = visible.includes(w)
                    ? visible.filter((i) => i !== w)
                    : [...visible, w];
                  localStorage.setItem(key, next.join(","));
                  setVisible(next);
                }}
              >
                {names[w]}
              </button>
            ))}
            <button
              onClick={() => {
                setVisible([...widgets]);
                localStorage.removeItem(key);
              }}
            >
              Reset layout
            </button>
          </div>
        </>
      )}
      {(!!agenda.length || !!habits.length) && (
        <div className="today-strip">
          {agenda.length > 0 && (
            <button onClick={() => actions.open(agenda[0].entry)}>
              <CalendarDays size={18} />
              {agenda[0].entry.value.allDay
                ? "All day"
                : format(agenda[0].start, "HH:mm")}{" "}
              · {agenda[0].entry.value.title}
            </button>
          )}
          {habits.length > 0 && (
            <button onClick={() => go("habit")}>
              <Repeat size={18} />
              Habits today · {finished}/{habits.length}
            </button>
          )}
        </div>
      )}
      <div className="widgets">
        {visible.map((k) => {
          const list = lists[k],
            Icon = icons[k];
          return (
            <section className="box" key={k}>
              <button className="widget-heading" onClick={() => go(k)}>
                <Icon size={19} />
                {k === "task"
                  ? "Open tasks"
                  : k === "note"
                    ? "Recent notes"
                    : names[k]}{" "}
                <span>{list.length}</span>
                <ArrowRight className="ml-auto" size={17} />
              </button>
              {list.length ? (
                <Rows actions={actions} entries={list.slice(0, 3)} />
              ) : (
                <p className="quiet">
                  {
                    {
                      task: "No open tasks.",
                      note: "Your saved notes will appear here.",
                      inbox: "Nothing waiting to be sorted.",
                      reminders: "No upcoming reminders.",
                    }[k]
                  }
                </p>
              )}
            </section>
          );
        })}
      </div>
    </>
  );
}
