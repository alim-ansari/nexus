import { it, expect } from "vitest";
import { randomUUID } from "node:crypto";
import { openJournal, sealJournal } from "../packages/crypto";
import {
  copyGraph,
  item,
  type Operation,
  type RecordOf,
} from "../packages/schemas";
import { create, matches } from "../apps/web/src/productivity/engine";
import {
  reviewCard,
  documentHistory,
  wouldCycle,
} from "../apps/web/src/mind/engine";
const now = +new Date(2028, 1, 28, 23, 30);
it("limits history while retaining the most recent text and title", () => {
  let note = create("note", "One", now) as RecordOf<"note">;
  for (let i = 1; i <= 14; i++) {
    const next = { ...note, body: "revision " + i };
    note = { ...next, versions: documentHistory(note, next) };
  }
  expect(note.versions).toHaveLength(10);
  expect(note.versions?.[0].body).toBe("revision 13");
  expect(documentHistory(note, { ...note, favorite: true })).toHaveLength(10);
  expect(item.parse(note)).toEqual(note);
});
it("prevents cyclic nesting and remaps parent, related and course references on restore", () => {
  const a = randomUUID(),
    b = randomUUID(),
    c = randomUUID();
  const note = {
    ...(create("article", "Article") as RecordOf<"article">),
    parentId: a,
    related: [c],
  };
  expect(
    wouldCycle([{ local: { id: b } as Operation, value: note }], a, b),
  ).toBe(true);
  const rows = copyGraph([
    { id: a, value: create("idea", "Parent") },
    { id: b, value: note },
    { id: c, value: create("course", "Study") },
    {
      id: randomUUID(),
      value: {
        ...(create("flashcard", "Question") as RecordOf<"flashcard">),
        courseId: c,
        body: "Answer",
      },
    },
  ]);
  expect(rows[1].value).toMatchObject({
    parentId: rows[0].id,
    related: [rows[2].id],
  });
  expect(rows[3].value).toMatchObject({ courseId: rows[2].id });
});
it("keeps separately locked journal text out of search, backups and previews until unlocked", async () => {
  const pass = randomUUID();
  const value = {
    ...(create("journal", "Secret plan", now) as RecordOf<"journal">),
    body: "private words",
    mood: "hopeful",
    tags: ["secret"],
  };
  const sealed = await sealJournal(value, pass);
  expect(JSON.stringify(sealed)).not.toMatch(
    /Secret plan|private words|hopeful|secret/,
  );
  expect(matches({ local: {} as Operation, value: sealed }, "hopeful")).toBe(
    false,
  );
  expect(await openJournal(sealed, pass)).toEqual(value);
  await expect(openJournal(sealed, randomUUID())).rejects.toThrow();
  await expect(
    openJournal({ ...sealed, date: "2028-03-01" }, pass),
  ).rejects.toThrow();
});
it("schedules in local calendar days and validates flashcards and book progress", () => {
  const card = create("flashcard", "Question", now) as RecordOf<"flashcard">;
  expect(item.safeParse(card).success).toBe(false);
  const reviewed = reviewCard({ ...card, body: "Answer" }, "Good", now);
  expect(reviewed.due).toBe("2028-03-01");
  expect(reviewCard(reviewed, "Easy", now).interval).toBe(6);
  expect(reviewCard(reviewed, "Again", now).due).toBe("2028-02-28");
  expect(
    item.safeParse({ ...create("book", "Book"), page: 21, pages: 20 }).success,
  ).toBe(false);
});
