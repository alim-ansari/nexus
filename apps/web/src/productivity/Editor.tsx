import { StudyFields, studyData } from "../mind/Fields";
import { Fields, planningData } from "../planning/Fields";
import { useState, type FormEvent } from "react";
import {
  Archive,
  ArchiveRestore,
  Trash2,
  X,
  BellPlus,
  SlidersHorizontal,
  CalendarClock,
  LockKeyhole,
} from "lucide-react";
import { item, type Item } from "../../../../packages/schemas";
import type { Entry } from "../store";
import { labels, convert, details, localTime, when, type Kind } from "./engine";
export type Draft = { entry?: Entry; initial: Item };
export type Choice = "local" | "remote" | "both";
export function Editor({
  draft,
  items,
  save,
  close,
  busy,
}: {
  draft: Draft;
  items: Entry[];
  save: (v: Item | null, c?: Choice) => void;
  close: () => void;
  busy: boolean;
}) {
  const { entry, initial } = draft;
  const [extraTimes, more] = useState(
    (initial.extraReminders ?? []).map(localTime),
  );
  const [kind, setKind] = useState(initial.kind);
  const [error, setError] = useState("");
  const current = convert(initial, kind);
  const label = labels[kind];
  function submit(e: FormEvent<HTMLFormElement>, archived = initial.archived) {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const get = (name: string) => String(fields.get(name) ?? "");
    const time = get("reminder");
    const remindAt = time ? new Date(time).getTime() : null;
    if (time && (!remindAt || localTime(remindAt) !== time)) {
      setError("Choose a valid local reminder time.");
      return;
    }
    const times = Array.from(
      new Set([
        ...(remindAt ? [remindAt] : []),
        ...extraTimes.filter(Boolean).map((t) => new Date(t).getTime()),
      ]),
    ).sort((a, b) => a - b);
    let extra;
    try {
      extra = planningData(current, fields);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Invalid planning details.",
      );
      return;
    }
    const result = item.safeParse({
      ...current,
      ...extra,
      ...studyData(current, fields),
      archived,
      title: get("title"),
      body: get("body"),
      updated: Date.now(),
      remindAt: times[0] ?? null,
      extraReminders: times.slice(1),
      tags: Array.from(
        new Set(
          get("tags")
            .split(",")
            .map((t) => t.trim().replace(/^#/, ""))
            .filter(Boolean),
        ),
      ),
      ...(kind === "task"
        ? {
            priority: get("priority"),
            due: get("due") || null,
            postponed:
              current.kind === "task"
                ? (current.postponed ?? 0) +
                  (current.due && get("due") > current.due ? 1 : 0)
                : 0,
            repeat: get("repeat"),
          }
        : {}),
    });
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    save(result.data);
  }
  return (
    <section className="composer">
      <div className="flex justify-between items-center mb-4">
        <h2>
          {entry?.remote
            ? "Resolve conflict"
            : (entry ? "Edit " : "New ") + label}
        </h2>
        <button className="icon" aria-label="Close editor" onClick={close}>
          <X />
        </button>
      </div>
      {entry?.remote ? (
        <div className="grid gap-4">
          {(
            [
              ["This device", entry.value],
              ["Server", entry.other],
            ] as const
          ).map(([name, n]) => (
            <div key={name} className="box">
              <strong>{name}</strong>
              <h3>{n?.title ?? "Deleted"}</h3>
              {n && (
                <>
                  <small>
                    {details(n)} · Updated {when(n.updated)}
                  </small>
                  <p className="whitespace-pre-wrap">{n.body}</p>
                  {n.kind !== "note" && n.kind !== "inbox" && (
                    <details>
                      <summary>All fields</summary>
                      <pre className="whitespace-pre-wrap">
                        {JSON.stringify(
                          n,
                          (key, value) =>
                            key === "data" &&
                            (n.kind === "row" || n.kind === "finance")
                              ? "[attachment]"
                              : value,
                          2,
                        )}
                      </pre>
                    </details>
                  )}
                  {n.kind === "task" && (
                    <p>
                      Completion history ·{" "}
                      {n.history.map(when).join(", ") || "None"}
                    </p>
                  )}
                </>
              )}
            </div>
          ))}
          <p>Review both versions before choosing which to keep.</p>
          <div className="flex flex-wrap gap-2">
            {entry.value &&
              entry.other &&
              entry.value.kind !== "finance" &&
              entry.other.kind !== "finance" && (
                <button
                  disabled={busy}
                  className="primary"
                  onClick={() => save(entry.value, "both")}
                >
                  Keep both
                </button>
              )}
            <button
              disabled={busy}
              className="secondary"
              onClick={() => save(entry.value, "local")}
            >
              Keep device version
            </button>
            <button
              disabled={busy}
              className="secondary"
              onClick={() => save(entry.other ?? null, "remote")}
            >
              Keep server version
            </button>
          </div>
        </div>
      ) : (
        <form
          className="box"
          onSubmit={(e) =>
            submit(
              e,
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute("name") ===
                "archive"
                ? !initial.archived
                : initial.archived,
            )
          }
        >
          <div className="editor">
            {(initial.kind === "note" || initial.kind === "inbox") && (
              <label className="inline-select">
                Save as
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as Kind)}
                >
                  <option value="inbox">Inbox item</option>
                  <option value="task">Task</option>
                  <option value="note">Note</option>
                </select>
              </label>
            )}
            <input
              name="title"
              aria-label="Title"
              placeholder={kind === "flashcard" ? "Question or term" : "Title"}
              defaultValue={initial.title}
              autoFocus
              maxLength={160}
              required
            />
            <textarea
              rows={3}
              name="body"
              aria-label={
                kind === "flashcard"
                  ? "Answer"
                  : kind === "note"
                    ? "Note body"
                    : "Description"
              }
              placeholder={
                kind === "flashcard"
                  ? "Answer or definition"
                  : kind === "book"
                    ? "Summary"
                    : kind === "course"
                      ? "Study plan"
                      : "Add details…"
              }
              defaultValue={initial.body}
              maxLength={40000}
            />
            <div className="fields">
              <StudyFields value={current} items={items} />
              {current.kind !== "task" && (
                <Fields value={current} items={items} />
              )}
              {current.kind === "task" && (
                <>
                  <label>
                    Due date
                    <input
                      type="date"
                      name="due"
                      defaultValue={current.due ?? ""}
                    />
                  </label>
                  <label>
                    Priority
                    <select name="priority" defaultValue={current.priority}>
                      {["High", "Normal", "Low"].map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                </>
              )}
            </div>
            {current.kind === "task" && (
              <details
                className="options"
                open={
                  !!(
                    current.projectId ||
                    current.minutes ||
                    current.repeat !== "Never"
                  )
                }
              >
                <summary>
                  <SlidersHorizontal size={16} />
                  Project, estimate & repeat
                </summary>
                <div className="fields">
                  <Fields value={current} items={items} />
                  <label>
                    Repeat
                    <select name="repeat" defaultValue={current.repeat}>
                      {["Never", "Daily", "Weekly", "Monthly"].map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                </div>
              </details>
            )}
            <details
              className="options"
              open={
                !!(
                  initial.remindAt ||
                  initial.tags.length ||
                  initial.extraReminders?.length ||
                  initial.kind === "inbox"
                )
              }
            >
              <summary>
                <CalendarClock size={16} />
                Reminders & tags
              </summary>
              <div className="fields">
                <label>
                  Reminder
                  <input
                    name="reminder"
                    type="datetime-local"
                    defaultValue={
                      initial.remindAt ? localTime(initial.remindAt) : ""
                    }
                  />
                </label>
                {extraTimes.map((t, i) => (
                  <label key={i}>
                    Additional reminder {i + 1}
                    <input
                      type="datetime-local"
                      value={t}
                      onChange={(e) =>
                        more(
                          extraTimes.map((v, j) =>
                            i === j ? e.target.value : v,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <label>
                  Tags
                  <input
                    name="tags"
                    defaultValue={initial.tags.join(", ")}
                    placeholder="work, personal"
                  />
                </label>
              </div>
              <button
                className="add-time"
                type="button"
                disabled={extraTimes.length >= 8}
                onClick={() => more([...extraTimes, ""])}
              >
                <BellPlus size={16} /> Add reminder
              </button>
            </details>
            {current.kind === "task" && current.history.length > 0 && (
              <details>
                <summary>Completion history ({current.history.length})</summary>
                {current.history.map((t, i) => (
                  <p key={i}>{when(t)}</p>
                ))}
              </details>
            )}
          </div>

          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button disabled={busy} className="primary">
              Save {label}
            </button>
            {!entry && (
              <span className="help">
                <LockKeyhole size={14} /> Save before leaving
              </span>
            )}
            {entry && (
              <>
                <button
                  disabled={busy}
                  name="archive"
                  aria-label={
                    initial.archived ? "Restore item" : "Archive item"
                  }
                >
                  {initial.archived ? (
                    <>
                      <ArchiveRestore size={17} />
                      Restore
                    </>
                  ) : (
                    <>
                      <Archive size={17} />
                      Archive
                    </>
                  )}
                </button>
                <button
                  disabled={busy}
                  className="danger"
                  type="button"
                  onClick={() => {
                    if (confirm("Delete this item on all devices?")) save(null);
                  }}
                >
                  <Trash2 size={17} />
                  Delete
                </button>
              </>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
