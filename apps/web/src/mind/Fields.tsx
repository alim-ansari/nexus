import type { Item } from "../../../../packages/schemas";
import type { Entry } from "../store";
import { active } from "../planning/engine";
export function StudyFields({
  value: v,
  items,
}: {
  value: Item;
  items: Entry[];
}) {
  if (v.kind === "course")
    return (
      <>
        <label>
          Subject
          <input name="subject" maxLength={160} defaultValue={v.subject} />
        </label>
        <label>
          Finish by
          <input type="date" name="deadline" defaultValue={v.deadline ?? ""} />
        </label>
        <label>
          Next revision
          <input type="date" name="review" defaultValue={v.review ?? ""} />
        </label>
        <label className="full">
          Lessons · one per line, use Chapter / Lesson to group
          <textarea
            name="lessons"
            placeholder={"Introduction / Key concepts\nIntroduction / Practice"}
            defaultValue={v.lessons
              .map((l) => (l.done ? "[x] " : "") + l.title)
              .join("\n")}
          />
        </label>
      </>
    );
  if (v.kind === "flashcard") {
    const courses = active(items, "course");
    return (
      <>
        <label>
          Deck
          <input name="deck" required maxLength={160} defaultValue={v.deck} />
        </label>
        <label>
          Course
          <select name="courseId" defaultValue={v.courseId ?? ""}>
            <option value="">None</option>
            {v.courseId && !courses.some((c) => c.local.id === v.courseId) && (
              <option value={v.courseId}>Keep unavailable course</option>
            )}
            {courses.map((c) => (
              <option key={c.local.id} value={c.local.id}>
                {c.value.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Review date
          <input name="due" required type="date" defaultValue={v.due} />
        </label>
      </>
    );
  }
  if (v.kind !== "book") return null;
  return (
    <>
      <label>
        Author
        <input name="author" maxLength={160} defaultValue={v.author} />
      </label>
      <label>
        Reading status
        <select name="status" defaultValue={v.status}>
          {["Reading list", "Reading", "Completed"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
      </label>
      <label>
        Total pages (0 if unknown)
        <input
          type="number"
          name="pages"
          min="0"
          required
          defaultValue={v.pages}
        />
      </label>
      <label>
        Current page
        <input
          type="number"
          min="0"
          name="page"
          required
          defaultValue={v.page}
        />
      </label>
      <label>
        Rating
        <select name="rating" defaultValue={v.rating}>
          {[0, 1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n ? n + " / 5" : "Unrated"}
            </option>
          ))}
        </select>
      </label>
      <label className="full">
        Highlights and quotations
        <textarea
          name="highlights"
          defaultValue={v.highlights}
          maxLength={12000}
        />
      </label>
      <label className="full">
        Lessons learned
        <textarea name="lessons" defaultValue={v.lessons} maxLength={12000} />
      </label>
    </>
  );
}
export function studyData(v: Item, fields: FormData) {
  const get = (k: string) => String(fields.get(k) ?? "").trim();
  if (v.kind === "book")
    return {
      author: get("author"),
      status: get("status"),
      pages: Number(get("pages")),
      page: Number(get("page")),
      rating: Number(get("rating")),
      highlights: get("highlights"),
      lessons: get("lessons"),
    };
  if (v.kind === "course")
    return {
      subject: get("subject"),
      review: get("review") || null,
      deadline: get("deadline") || null,
      lessons: get("lessons")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean)
        .map((l) => ({
          title: l.replace(/^\[x\]\s*/, ""),
          done: l.startsWith("[x]"),
        })),
    };
  if (v.kind === "flashcard")
    return {
      deck: get("deck"),
      courseId: get("courseId") || null,
      due: get("due"),
    };
  return {};
}
