import { useState } from "react";
import { BookOpen, GraduationCap, Layers3, ChevronRight } from "lucide-react";
import type { Item, RecordOf } from "../../../../packages/schemas";
import { active, type Row } from "../planning/engine";
import { create, day, when } from "../productivity/engine";
import { reviewCard, type Grade } from "./engine";
import type { MindProps } from "./Mind";
type StudyRow = Row<"course"> | Row<"book">;
export function Study(p: MindProps & { rows: StudyRow[] }) {
  const [status, setStatus] = useState("All");
  return (
    <>
      {p.view === "book" && (
        <div className="filters">
          {["All", "Reading list", "Reading", "Completed"].map((name) => (
            <button
              key={name}
              aria-pressed={status === name}
              onClick={() => setStatus(name)}
            >
              {name}
            </button>
          ))}
        </div>
      )}
      {p.rows
        .filter(
          (e) =>
            e.value.kind === "course" ||
            status === "All" ||
            e.value.status === status,
        )
        .map((e) => (
          <StudyItem key={e.local.id} {...p} entry={e} />
        ))}
      {p.view === "book" &&
        status !== "All" &&
        p.rows.length > 0 &&
        !p.rows.some(
          (e) => e.value.kind === "book" && e.value.status === status,
        ) && <p>No books in this view.</p>}
    </>
  );
}
function StudyItem({
  entry,
  actions,
  commit,
  compose,
  items,
}: MindProps & { entry: StudyRow }) {
  const [error, setError] = useState("");
  const [logging, log] = useState(false);
  const v = entry.value;
  const total = v.kind === "course" ? v.lessons.length : v.pages;
  const progress =
    v.kind === "course" ? v.lessons.filter((l) => l.done).length : v.page;
  const Icon = v.kind === "book" ? BookOpen : GraduationCap;
  const minutes = v.sessions.reduce((sum, s) => sum + s.minutes, 0);
  const cards = active(items, "flashcard").filter(
    (e) => e.value.courseId === entry.local.id,
  );
  const today = day(actions.now);
  const chapters = new Map<string, number[]>();
  if (v.kind === "course")
    v.lessons.forEach((l, i) => {
      const chapter = l.title.includes("/")
        ? l.title.split("/")[0].trim()
        : "Lessons";
      if (!chapters.has(chapter)) chapters.set(chapter, []);
      chapters.get(chapter)!.push(i);
    });
  return (
    <section className="box study">
      <div className="studyhead">
        <div className="emblem">
          <Icon size={23} />
        </div>
        <button className="mainlink" onClick={() => actions.open(entry)}>
          <h3>{v.title}</h3>
          <small>
            {v.kind === "course"
              ? [v.subject, v.deadline && "Finish by " + v.deadline]
                  .filter(Boolean)
                  .join(" · ")
              : [v.author, v.status, v.rating ? v.rating + " / 5" : ""]
                  .filter(Boolean)
                  .join(" · ")}
          </small>
        </button>
        <button
          className="secondary ml-auto"
          onClick={() => actions.open(entry)}
        >
          Edit
        </button>
      </div>
      <div className="meter">
        <progress
          aria-label="Progress"
          max={total || 1}
          value={
            v.kind === "book" && v.status === "Completed"
              ? total || 1
              : progress
          }
        />
        <span>
          {progress} / {total || "–"}{" "}
          {v.kind === "course" ? "lessons" : "pages"}
        </span>
      </div>
      {v.body && <p className="whitespace-pre-wrap">{v.body}</p>}
      {v.kind === "course" ? (
        <>
          {v.review && (
            <p className={v.review <= today ? "danger" : "help"}>
              Revision · {v.review}
            </p>
          )}
          {[...chapters].map(([title, indices]) => (
            <details key={title} open>
              <summary>
                {title} · {indices.filter((i) => v.lessons[i].done).length}/
                {indices.length}
              </summary>
              {indices.map((i) => (
                <label className="checkfield" key={i}>
                  <input
                    type="checkbox"
                    checked={v.lessons[i].done}
                    disabled={actions.busy}
                    onChange={() =>
                      commit(
                        {
                          ...v,
                          lessons: v.lessons.map((l, j) =>
                            j === i ? { ...l, done: !l.done } : l,
                          ),
                        },
                        entry,
                      )
                    }
                  />
                  {v.lessons[i].title.replace(/^[^/]+\/\s*/, "")}
                </label>
              ))}
            </details>
          ))}
        </>
      ) : (
        <>
          {v.highlights && (
            <details>
              <summary>Highlights and quotations</summary>
              <p className="whitespace-pre-wrap">{v.highlights}</p>
            </details>
          )}
          {v.lessons && (
            <details>
              <summary>Lessons learned</summary>
              <p className="whitespace-pre-wrap">{v.lessons}</p>
            </details>
          )}
        </>
      )}
      <div className="flex gap-4 flex-wrap items-center mt-4">
        <button className="secondary" onClick={() => log(!logging)}>
          {logging
            ? "Cancel"
            : v.kind === "course"
              ? "Log study"
              : "Log reading"}
        </button>
        {v.kind === "course" && (
          <>
            <button
              onClick={() =>
                compose({
                  ...(create("flashcard") as RecordOf<"flashcard">),
                  courseId: entry.local.id,
                  deck: v.title,
                })
              }
            >
              Add flashcard
            </button>
            {cards.length > 0 && (
              <button onClick={() => actions.go("flashcard")}>
                {cards.length} cards <ChevronRight size={15} />
              </button>
            )}
          </>
        )}
      </div>
      {logging && (
        <form
          className="fields"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const session = {
              minutes: Number(data.get("minutes")),
              date: String(data.get("date")),
              notes: String(data.get("notes")).trim(),
            };
            let next: Item;
            if (v.kind === "course")
              next = {
                ...v,
                sessions: [...v.sessions, session],
                review: String(data.get("review")) || null,
              };
            else {
              const page = Number(data.get("page"));
              if (v.pages && page > v.pages) {
                setError("Enter a page within the book.");
                return;
              }
              next = {
                ...v,
                sessions: [...v.sessions, { ...session, page }],
                page,
                status: v.pages && page === v.pages ? "Completed" : "Reading",
              };
            }
            setError("");
            commit(next, entry);
            log(false);
          }}
        >
          <label>
            Session date
            <input
              type="date"
              name="date"
              max={today}
              defaultValue={today}
              required
            />
          </label>
          <label>
            Minutes
            <input type="number" min="1" max="1440" name="minutes" required />
          </label>
          {v.kind === "book" ? (
            <label>
              Page reached
              <input
                name="page"
                type="number"
                min="0"
                max={v.pages || 1000000}
                defaultValue={v.page}
                required
              />
            </label>
          ) : (
            <label>
              Next revision
              <input type="date" name="review" defaultValue={v.review ?? ""} />
            </label>
          )}
          <label>
            Practice notes
            <input name="notes" maxLength={1000} />
          </label>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={actions.busy}>
            Save session
          </button>
        </form>
      )}
      {v.sessions.length > 0 && (
        <details>
          <summary>
            {v.sessions.length} sessions · {minutes} min
          </summary>
          {[...v.sessions].reverse().map((s, i) => (
            <p className="slot" key={i}>
              {s.date} · {s.minutes} min{"page" in s ? " · Page " + s.page : ""}{" "}
              {s.notes}
            </p>
          ))}
        </details>
      )}
    </section>
  );
}
export function Cards({
  rows,
  actions,
  commit,
}: MindProps & { rows: Row<"flashcard">[] }) {
  const [deck, setDeck] = useState("");
  const [shown, setShown] = useState("");
  const [last, setLast] = useState("");
  const [logs, setLogs] = useState(false);
  const today = day(actions.now);
  const list = rows.filter((e) => !deck || e.value.deck === deck);
  const due = list
    .filter((e) => e.value.due <= today)
    .sort(
      (a, b) =>
        Number(a.local.id === last) - Number(b.local.id === last) ||
        a.value.due.localeCompare(b.value.due) ||
        a.value.updated - b.value.updated,
    );
  const current = due[0];
  const revealed = current && shown === current.local.operation;
  return (
    <>
      <div className="deckbar">
        <select
          aria-label="Review deck"
          value={deck}
          onChange={(e) => {
            setDeck(e.target.value);
            setShown("");
          }}
        >
          <option value="">All decks</option>
          {[...new Set(rows.map((e) => e.value.deck))].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <span>
          {due.length} due · {list.length} cards
        </span>
      </div>
      {current ? (
        <section className="box flashcard">
          <small>
            <Layers3 size={18} /> {current.value.deck}
          </small>
          <h3>{current.value.title}</h3>
          {revealed ? (
            <>
              <p className="whitespace-pre-wrap">{current.value.body}</p>
              <div className="grades">
                {(["Again", "Hard", "Good", "Easy"] as Grade[]).map((grade) => {
                  const next = reviewCard(current.value, grade, actions.now);
                  return (
                    <button
                      key={grade}
                      disabled={actions.busy}
                      onClick={() => {
                        setLast(current.local.id);
                        setShown("");
                        commit(
                          reviewCard(current.value, grade, Date.now()),
                          current,
                        );
                      }}
                    >
                      {grade}
                      <small>
                        {next.interval ? next.interval + "d" : "Now"}
                      </small>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <button
              className="primary mx-auto"
              onClick={() => setShown(current.local.operation)}
            >
              Show answer
            </button>
          )}
        </section>
      ) : (
        list.length > 0 && (
          <p className="box">
            All caught up. Next review ·{" "}
            {list.map((e) => e.value.due).sort()[0]}
          </p>
        )
      )}
      {list.length > 0 && (
        <section className="box mt-5">
          <div className="flex justify-between items-center">
            <h3>Card library</h3>
            <button onClick={() => setLogs(!logs)}>
              {logs ? "Hide history" : "Review history"}
            </button>
          </div>
          {list.map((e) => (
            <div key={e.local.id}>
              <button className="slot" onClick={() => actions.open(e)}>
                <span>{e.value.title}</span>
                <small>
                  {e.value.deck} · Due {e.value.due}
                </small>
              </button>
              {logs && (
                <small>
                  {e.value.reviews.length
                    ? [...e.value.reviews]
                        .reverse()
                        .map((r) => when(r.at) + " · " + r.grade)
                        .join(" / ")
                    : "No reviews yet"}
                </small>
              )}
            </div>
          ))}
        </section>
      )}
    </>
  );
}
