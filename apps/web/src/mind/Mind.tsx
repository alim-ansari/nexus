import { Filters } from "../controls";
import { useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
} from "date-fns";
import {
  ChevronLeft,
  ChevronRight,
  FileText,
  LockKeyhole,
  Plus,
  Search,
  Star,
} from "lucide-react";
import {
  isWriting,
  type Item,
  type Writing,
  type RecordOf,
} from "../../../../packages/schemas";
import { active, type Row } from "../planning/engine";
import { create, day, labels, matches, names } from "../productivity/engine";
import type { Actions } from "../productivity/Lists";
import type { Entry } from "../store";
import { mind, type Mind } from "./engine";
import { Study, Cards } from "./Study";
import "./styles.css";
export type MindProps = {
  journalDate?: string;
  view: Mind | "note";
  items: Entry[];
  actions: Actions;
  compose: (v: Item) => void;
  commit: (v: Item, e: Entry) => void;
};
export default function MindSpace(p: MindProps) {
  const { view, actions, items, compose } = p;
  const [query, setQuery] = useState("");
  const [date, select] = useState("");
  const [month, setMonth] = useState(() =>
    startOfMonth(p.journalDate ? parseISO(p.journalDate) : actions.now),
  );
  const [folder, setFolder] = useState("");
  const [onlyStars, star] = useState(false);
  const [onlyTemplates, templates] = useState(false);
  const journal = view === "journal",
    docs = ["article", "idea", "principle", "note"].includes(view);
  const rows = active(items, view);
  const folders = [
    ...new Set(
      rows.flatMap((e) =>
        isWriting(e.value) && e.value.folder ? [e.value.folder] : [],
      ),
    ),
  ].sort();
  const filtered = rows
    .filter((e) => {
      const v = e.value;
      if (!matches(e, query)) return false;
      if (v.kind === "journal")
        return date
          ? v.date === date
          : query || v.date.slice(0, 7) === format(month, "yyyy-MM");
      if (!isWriting(v)) return true;
      return (
        (!folder || folder === v.folder) &&
        (!onlyStars || v.favorite) &&
        (!onlyTemplates || v.template)
      );
    })
    .sort((a, b) =>
      a.value.kind === "journal" && b.value.kind === "journal"
        ? b.value.date.localeCompare(a.value.date)
        : 0,
    );
  function add() {
    if (journal) {
      const d =
        date ||
        (format(month, "yyyy-MM") === format(actions.now, "yyyy-MM")
          ? day(actions.now)
          : day(month));
      compose({
        ...(create(
          "journal",
          format(parseISO(d), "EEEE, MMMM d, yyyy"),
        ) as RecordOf<"journal">),
        date: d,
      });
    } else compose(create(view));
  }
  const dates = new Set(active(items, "journal").map((e) => e.value.date));
  const today = day(actions.now);
  const noItems = filtered.length === 0;
  const empty = {
    journal: "Choose a date to write a reflection.",
    article: "Save an article and link it to your notes.",
    note: "Your notebook is empty",
    idea: "Capture an idea or start a brainstorm.",
    principle: "Write down a principle that guides your decisions.",
    course: "Add a course, then plan lessons and study sessions.",
    book: "Add a book to your reading list.",
    flashcard: "Create a card to start a review session.",
  };
  return (
    <div className="mind">
      <div className="flex justify-between items-center gap-2">
        <h2>{names[view]}</h2>
        <button className="primary" onClick={add}>
          <Plus size={17} />
          New {labels[view]}
        </button>
      </div>
      {view !== "note" && (
        <Filters value={view}>
          {(Object.keys(mind) as Mind[]).map((k) => (
            <button
              key={k}
              aria-pressed={k === view}
              onClick={() => actions.go(k)}
            >
              {names[k]}
            </button>
          ))}
        </Filters>
      )}
      <div className="mindfilters">
        <div className="input flex gap-2 items-center">
          <Search size={17} />
          <input
            aria-label="Filter items"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              select("");
            }}
            placeholder={
              journal
                ? "Search all dates and moods"
                : "Filter by name, text or #tag"
            }
          />
        </div>
        {docs && (
          <>
            {folders.length > 0 && (
              <select
                aria-label="Folder"
                value={folder}
                onChange={(e) => setFolder(e.target.value)}
              >
                <option value="">All folders</option>
                {folders.map((f) => (
                  <option key={f}>{f}</option>
                ))}
              </select>
            )}
            <button
              title="Favourites"
              aria-label="Favourites"
              className="icon"
              aria-pressed={onlyStars}
              onClick={() => star(!onlyStars)}
            >
              <Star size={18} />
            </button>
            <button
              className="secondary"
              aria-pressed={onlyTemplates}
              onClick={() => templates(!onlyTemplates)}
            >
              Templates
            </button>
          </>
        )}
      </div>
      <div className={journal ? "diary" : ""}>
        {journal && (
          <section className="box month">
            <div className="month-label">
              <button
                aria-label="Previous month"
                onClick={() => {
                  setMonth(addMonths(month, -1));
                  setQuery("");
                  select("");
                }}
              >
                <ChevronLeft size={18} />
              </button>
              <strong>{format(month, "MMMM yyyy")}</strong>
              <button
                aria-label="Next month"
                onClick={() => {
                  setMonth(addMonths(month, 1));
                  setQuery("");
                  select("");
                }}
              >
                <ChevronRight size={18} />
              </button>
            </div>
            <div className="monthgrid">
              {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                <small key={i}>{d}</small>
              ))}
              {eachDayOfInterval({
                start: startOfWeek(month, { weekStartsOn: 1 }),
                end: endOfWeek(endOfMonth(month), { weekStartsOn: 1 }),
              }).map((d) => {
                const key = day(d);
                return (
                  <button
                    key={key}
                    className={
                      (dates.has(key) ? "written " : "") +
                      (key === today ? "current" : "")
                    }
                    disabled={d.getMonth() !== month.getMonth()}
                    aria-label={key}
                    aria-pressed={date === key}
                    onClick={() => {
                      setQuery("");
                      select(date === key ? "" : key);
                    }}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>
            <button
              className="mx-auto mt-4"
              onClick={() => {
                select(today);
                setQuery("");
                setMonth(startOfMonth(actions.now));
              }}
            >
              Today
            </button>
          </section>
        )}
        <div className="mindlist">
          {view === "book" || view === "course" ? (
            <Study {...p} rows={filtered as (Row<"course"> | Row<"book">)[]} />
          ) : view === "flashcard" ? (
            <Cards {...p} rows={filtered as Row<"flashcard">[]} />
          ) : (
            filtered.map((e) => {
              const v = e.value as Writing;
              const locked = v.kind === "journal" && !!v.privateBox;
              const parent = items.find(
                (i) => i.local.id === v.parentId,
              )?.value;
              return (
                <section className="box docrow" key={e.local.id}>
                  <button className="mainlink" onClick={() => actions.open(e)}>
                    <small>
                      {locked ? (
                        <LockKeyhole size={15} />
                      ) : v.favorite ? (
                        <Star size={15} fill="currentColor" />
                      ) : (
                        <FileText size={15} />
                      )}
                      {v.kind === "journal"
                        ? [format(parseISO(v.date), "EEE, MMM d, yyyy"), v.mood]
                            .filter(Boolean)
                            .join(" · ")
                        : [
                            v.folder,
                            parent?.title,
                            format(v.updated, "MMM d, yyyy"),
                          ]
                            .filter(Boolean)
                            .join(" / ")}
                    </small>
                    <h3>{v.title}</h3>
                    {v.body && <span className="excerpt">{v.body}</span>}
                    {v.tags.length > 0 && (
                      <small>{v.tags.map((t) => "#" + t).join(" ")}</small>
                    )}
                  </button>
                  {v.template && (
                    <button
                      className="secondary mt-3"
                      onClick={() =>
                        compose({
                          ...v,
                          template: false,
                          title: "",
                          favorite: false,
                          versions: [],
                          remindAt: null,
                        })
                      }
                    >
                      Use template
                    </button>
                  )}
                </section>
              );
            })
          )}
          {noItems && (
            <div className="box quiet">
              {query || onlyStars || onlyTemplates || folder
                ? "No matching items."
                : empty[view]}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
