import { useState } from "react";
import { parse } from "chrono-node/en";
import { create, day, localTime, type Kind } from "./engine";
import type { Item } from "../../../../packages/schemas";
export function captureSuggestion(text: string, now = new Date()) {
  const match = parse(text, now, { forwardDate: true })[0];
  const task = /^(task:|todo:|remind me\b)/i.test(text) || !!match;
  const kind: Kind = /^note:/i.test(text) ? "note" : task ? "task" : "inbox";
  return { kind, date: match?.date(), timed: match?.start.isCertain("hour") };
}
export default function Capture({
  ask,
  submit,
  busy,
}: {
  ask: (q: string) => void;
  submit: (v: Item) => void;
  busy: boolean;
}) {
  const [text, setText] = useState("");
  const [choice, setChoice] = useState<Kind>();
  const [due, setDue] = useState<string>();
  const [alarm, setAlarm] = useState<string>();
  const suggestion = captureSuggestion(text.trim());
  const kind = choice ?? suggestion.kind;
  const date = due ?? (suggestion.date ? day(suggestion.date) : "");
  const time =
    alarm ??
    (kind === "task" && suggestion.timed && suggestion.date
      ? localTime(suggestion.date)
      : "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const value = create(kind, text.trim());
        if (value.kind === "task") value.due = date || null;
        if (time) value.remindAt = new Date(time).getTime();
        submit(value);
      }}
    >
      <input
        className="input w-full"
        autoFocus
        aria-label="Capture text"
        placeholder="A thought, task or reminder…"
        maxLength={160}
        value={text}
        required
        onChange={(e) => setText(e.target.value)}
      />
      <p className="help mt-2">
        Try “Call Alex tomorrow at 10am” or “Note: Book ideas”. Review the
        suggested details before saving.
      </p>
      <div className="fields">
        <label>
          Save to
          <select
            value={kind}
            onChange={(e) => setChoice(e.target.value as Kind)}
          >
            <option value="inbox">Inbox</option>
            <option value="task">Tasks</option>
            <option value="note">Private notes</option>
          </select>
        </label>
        {kind === "task" && (
          <label>
            Due date
            <input
              type="date"
              value={date}
              onChange={(e) => setDue(e.target.value)}
            />
          </label>
        )}
        <label>
          Reminder
          <input
            type="datetime-local"
            value={time}
            onChange={(e) => setAlarm(e.target.value)}
          />
        </label>
      </div>
      <div className="actions">
        <button disabled={busy || !text.trim()} className="primary">
          Save capture
        </button>
        <button type="button" className="secondary" onClick={() => ask(text)}>
          Ask assistant
        </button>
      </div>
    </form>
  );
}
