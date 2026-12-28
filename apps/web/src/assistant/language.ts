import { parse } from "chrono-node/en";
import { intent, type Intent } from "../../../../packages/schemas/actions";
import { day } from "../productivity/engine";

function clean(text: string) {
  return text
    .trim()
    .replace(/[.!?]+$/, "")
    .replace(
      /^(?:(?:hey )?nexus[, ]+)?(?:(?:can|could|would) you[, ]+)?(?:please[, ]+)?/i,
      "",
    )
    .trim();
}

// Read requests and dictated note contents must never turn into a second action.
export function split(text: string) {
  return text
    .split(/\n+/)
    .flatMap((line) => {
      const s = clean(line);
      if (!/^(?:I )?(?:spent|expense|completed|log workout)\b/i.test(s))
        return [s];
      return s.split(
        /(?:,\s*(?:and\s+)?|\s+and\s+)(?:then\s+)?(?=(?:i\s+)?(?:remind me|spent|completed|log workout)\b)/i,
      );
    })
    .map((s) => s.trim().replace(/[.!?]+$/, ""))
    .filter(Boolean);
}

const hours =
  "one two three four five six seven eight nine ten eleven twelve".split(" ");
function spokenTime(text: string) {
  return text.replace(
    /\bat (\w+)(?=\s*(?:[ap]\.?m\.?\b|in the |$))/gi,
    (all, word: string) => {
      const n = hours.indexOf(word.toLowerCase());
      return n < 0 ? all : "at " + (n + 1);
    },
  );
}
function schedule(
  arg: string,
  now: Date,
  mode: "move" | "remind" | "create",
): Intent {
  const text = spokenTime(arg);
  const dates = parse(text, now, { forwardDate: true });
  if (dates.length > 1 || dates[0]?.end)
    throw Error("Give one date and time per task.");
  const result = dates[0];
  if (!result) {
    if (mode === "create")
      return intent.parse({ action: "task.create", title: arg });
    throw Error("Say when, for example tomorrow at 5 PM.");
  }
  const timed = result.start.isCertain("hour");
  const time = result.date();
  if (mode === "remind" && !timed)
    throw Error("Include a time for the reminder, like tomorrow at 5 PM.");
  if (timed && +time <= +now) throw Error("Choose a future reminder time.");
  const before = text
    .slice(0, result.index)
    .trim()
    .replace(/(?:^|\s)(?:due|for|to|on|at)[, ]*$/i, "");
  const after = text
    .slice(result.index + result.text.length)
    .trim()
    .replace(/^[, ]*(?:to )?/i, "");
  if (before && after && mode === "move")
    throw Error("Say the task name followed by one new date.");
  const title = [before, after].filter(Boolean).join(" ").trim();
  if (!title) throw Error("Include a task name.");
  return intent.parse({
    action: mode === "move" ? "task.move" : "task.create",
    title,
    date: day(time),
    alarm: timed ? +time : undefined,
  });
}

export function interpret(text: string, now: Date): Intent | undefined {
  const s = clean(text)
    .replace(/^I\s+/i, "")
    .replace(/^show me /i, "show ");
  const named =
    /^(?:rename|change the name of) (?:(?:my|the) )?(task|note) (?:called )?(.+?) to (.+)$/i.exec(
      s,
    );
  if (named)
    return intent.parse({
      action: named[1].toLowerCase() + ".rename",
      title: named[2],
      replacement: named[3],
    });
  const update =
    /^(?:update|edit|change) (?:(?:my|the) )?note (?:called )?(.+?) to (?:say|read) (.+)$/i.exec(
      s,
    ) ??
    /^(?:update|edit|change) (?:(?:my|the) )?note (?:called )?(.+?) (?:to|with) (.+)$/i.exec(
      s,
    );
  if (update)
    return intent.parse({
      action: "note.update",
      title: update[1],
      content: update[2],
    });
  const append =
    /^(?:add(?! (?:a |a new )?note )|append) (.+?) to (?:(?:my|the) )?note (?:called )?(.+)$/i.exec(
      s,
    );
  if (append)
    return intent.parse({
      action: "note.append",
      title: append[2],
      content: append[1],
    });
  const op =
    /^(delete|remove|read|show|open|complete|completed|finish|finished|reopen|log) (?:(?:the|my) )?(task|note|habit)[: ]+(?:called |named )?(.+)$/i.exec(
      s,
    );
  if (op) {
    const verb = op[1].toLowerCase(),
      kind = op[2].toLowerCase();
    const action = /^(read|show|open)$/.test(verb)
      ? "read"
      : /^(delete|remove)$/.test(verb)
        ? "delete"
        : /^(completed?|finish(?:ed)?)$/.test(verb)
          ? "complete"
          : verb;
    return intent.parse({ action: kind + "." + action, title: op[3] });
  }
  const done =
    /^mark (?:(?:the |my )?task )?(.+?) (?:as )?(done|complete|completed|incomplete|open)$/i.exec(
      s,
    );
  if (done)
    return intent.parse({
      action: /^(incomplete|open)$/i.test(done[2])
        ? "task.reopen"
        : "task.complete",
      title: done[1],
    });
  const finish =
    /^(?:complete|finish|finished|checked off|check off) (.+)$/i.exec(s);
  if (finish)
    return intent.parse({ action: "task.complete", title: finish[1] });
  const due =
    /^(?:set|change|update) (?:the )?due date (?:of|for) (?:(?:my |the )?task )?(.+)$/i.exec(
      s,
    );
  if (due) return schedule(due[1], now, "move");
  const move =
    /^(?:move|reschedule|postpone|push)[: ]+(?:(?:my |the )?task )?(.+)$/i.exec(
      s,
    );
  if (move) return schedule(move[1], now, "move");
  const reminder =
    /^(?:remind me|(?:set|add|create) (?:a )?reminder)(?: to| for)?[: ]+(.+)$/i.exec(
      s,
    );
  if (reminder) return schedule(reminder[1], now, "remind");
  const task =
    /^(?:(?:create|make|add|set|write) (?:(?:a )?new |a )?)?(?:task|to[ -]?do)(?: to| called| named)?[: ]+(.+)$|^add (.+?) to my (?:tasks?|to[ -]?do list|task list)(?: (.+))?$|^(?:need to|have to) (.+)$/i.exec(
      s,
    );
  if (task)
    return schedule(
      task[1] ?? task[4] ?? [task[2], task[3]].filter(Boolean).join(" "),
      now,
      "create",
    );
  const note =
    /^(?:(?:create|add|write|take|make) (?:(?:a )?new |a )?)?(note|journal)(?: entry)?(?: called| named| to| that)?[: ]+(.+)$/i.exec(
      s,
    );
  if (note) {
    const parts = /^(.+?)(?: (?:saying|that says|with text) |:\s+)(.+)$/i.exec(
      note[2],
    );
    const title = parts?.[1] ?? note[2];
    return intent.parse({
      action: note[1].toLowerCase() + ".create",
      title,
      content: parts?.[2],
    });
  }
  const expense =
    /^(?:spent|expense:?|(?:add|log) (?:an? )?expense(?: of)?|add(?=.+\bexpense$))\s*(?:₹|INR|USD|\$)?\s*(\d+(?:\.\d{1,2})?)\s+(?:(?:rupees?|dollars?) )?(?:(?:on|for|as a|as an) )?(.+?)(?: expense)?$/i.exec(
      s,
    );
  if (expense)
    return intent.parse({
      action: "finance.expense",
      amount: expense[1],
      title: expense[2],
    });
  const workout =
    /^(?:completed|log workout:?|workout:?)\s+(?:(\d+)\s+)?(.+)$/i.exec(s);
  if (
    workout &&
    (/^(?:log )?workout/i.test(s) ||
      /\b(?:workout|push[- ]?ups?|pull[- ]?ups?|sit[- ]?ups?|squats?|lunges?|burpees?|running|cycling|yoga)\b/i.test(
        s,
      ))
  )
    return intent.parse({
      action: "body.workout",
      title: workout[2].replace(/^my workout$/i, "Workout"),
      reps: workout[1] ? Number(workout[1]) : undefined,
    });
  if (/^completed /i.test(s))
    return intent.parse({ action: "task.complete", title: s.slice(10) });
}
