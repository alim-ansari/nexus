import { addDays, format, parseISO } from "date-fns";
import {
  isWriting,
  type Item,
  type Writing,
  type RecordOf,
} from "../../../../packages/schemas";
import type { Entry } from "../store";
export const mind = {
  journal: "Journal",
  article: "Knowledge base",
  course: "Learning",
  book: "Books",
  flashcard: "Flashcards",
  idea: "Ideas",
  principle: "Principles",
};
export type Mind = keyof typeof mind;
export function isMind(k: string): k is Mind {
  return Object.hasOwn(mind, k);
}
export const mindLabels = {
  journal: "entry",
  article: "article",
  course: "course",
  book: "book",
  flashcard: "flashcard",
  idea: "idea",
  principle: "principle",
};
export const prompts = {
  "Free writing": "",
  Morning: "What matters most today? What would make this a good day?",
  Evening: "What went well today? What would I change tomorrow?",
  Gratitude: "What am I grateful for, and why?",
  Reflection: "What did I learn from a recent challenge?",
  Mood: "How do I feel right now? What influenced that feeling?",
  Custom: "",
};
export const isoDay = (d: Date | number) => format(d, "yyyy-MM-dd");
export function mindDefaults(kind: Mind, now: number) {
  switch (kind) {
    case "journal":
      return { kind, date: isoDay(now), mood: "", prompt: "" };
    case "article":
    case "idea":
    case "principle":
      return { kind };
    case "course":
      return {
        kind,
        subject: "",
        lessons: [],
        review: null,
        deadline: null,
        sessions: [],
      };
    case "book":
      return {
        kind,
        author: "",
        page: 0,
        pages: 0,
        status: "Reading list" as const,
        rating: 0,
        highlights: "",
        lessons: "",
        sessions: [],
      };
    case "flashcard":
      return {
        kind,
        courseId: null,
        deck: "General",
        due: isoDay(now),
        interval: 0,
        reviews: [],
      };
  }
}
export function knowledgeText(v: Item) {
  switch (v.kind) {
    case "book":
      return [
        v.author,
        v.highlights,
        v.lessons,
        ...v.sessions.map((s) => s.notes),
      ];
    case "course":
      return [
        v.subject,
        ...v.lessons.map((l) => l.title),
        ...v.sessions.map((s) => s.notes),
      ];
    case "flashcard":
      return [v.deck];
    case "journal":
      return [v.date, v.prompt, v.mood];
    default:
      return isWriting(v) ? [v.folder] : [];
  }
}
export function documentHistory(before: Writing | undefined, next: Writing) {
  const prior = before?.versions ?? [];
  if (!before || (before.title === next.title && before.body === next.body))
    return prior;
  const history = [
    { at: before.updated, title: before.title, body: before.body },
    ...prior,
  ];
  let bytes = 0;
  return history
    .slice(0, 10)
    .filter(
      (v) =>
        (bytes += new TextEncoder().encode(JSON.stringify(v)).length) <= 60000,
    );
}
export function wouldCycle(
  entries: Entry[],
  id: string | undefined,
  parent: string,
) {
  const parents = new Map(
    entries.flatMap((e) =>
      e.value && isWriting(e.value) && e.value.parentId
        ? [[e.local.id, e.value.parentId] as const]
        : [],
    ),
  );
  const seen = new Set(id ? [id] : []);
  let cursor: string | undefined = parent;
  while (cursor) {
    if (seen.has(cursor)) return true;
    seen.add(cursor);
    cursor = parents.get(cursor);
  }
  return false;
}
export type Grade = "Again" | "Hard" | "Good" | "Easy";
export function reviewCard(
  card: RecordOf<"flashcard">,
  grade: Grade,
  at: number,
): RecordOf<"flashcard"> {
  const prior = card.interval;
  const interval = Math.min(
    3650,
    grade === "Again"
      ? 0
      : grade === "Hard"
        ? Math.max(1, Math.round(prior * 1.2))
        : grade === "Good"
          ? Math.max(2, Math.round(prior * 2))
          : Math.max(4, Math.round(prior * 3)),
  );
  return {
    ...card,
    interval,
    due: isoDay(addDays(parseISO(isoDay(at)), interval)),
    reviews: [...card.reviews, { at, grade }],
    updated: at,
  };
}
