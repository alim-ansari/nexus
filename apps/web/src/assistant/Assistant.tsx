import { useRef, useState } from "react";
import type { Currency } from "../../../../packages/schemas/finance";
import type { LinkedItem } from "../../../../packages/schemas";
import type { PendingChange, Entry } from "../store";
import { active } from "../planning/engine";
import { review, sameProposal, activity, type Review } from "./commands";
import { Voice, Playback } from "./Voice";
import {
  ArrowUpRight,
  ListChecks,
  NotebookPen,
  CalendarClock,
  Search,
} from "lucide-react";
import "./styles.css";
export type Execute = (
  changes: PendingChange[],
  log: LinkedItem,
) => Promise<Entry[]>;
export default function Assistant({
  items,
  busy,
  currency,
  execute,
  open,
  seed,
}: {
  items: Entry[];
  busy: boolean;
  currency: Currency;
  execute: Execute;
  open: (e: Entry) => void;
  seed: string;
}) {
  const [text, set] = useState(seed);
  const [listening, listen] = useState(false);
  const [account, select] = useState("");
  const [plan, show] = useState<Review & { at: Date }>();
  const [result, report] = useState("");
  const [undo, remember] = useState<PendingChange[]>();
  const locked = useRef(false);
  const accounts = active(items, "finance").filter(
    (l) =>
      l.value.currency === currency &&
      l.value.detail.type === "Account" &&
      !l.value.detail.closed,
  );
  function reset() {
    show(undefined);
    report("");
    remember(undefined);
  }
  function proposal(value: string, at: Date) {
    return review(
      value,
      items,
      currency,
      account || (accounts.length === 1 ? accounts[0].local.id : ""),
      at,
    );
  }
  function preview(value = text) {
    reset();
    try {
      const at = new Date();
      show({ ...proposal(value, at), at });
    } catch (err) {
      report((err as Error).message);
    }
  }
  async function commit(changes: PendingChange[], reverse = false) {
    if (
      busy ||
      listening ||
      (!reverse && plan?.blocked) ||
      locked.current ||
      !changes.length
    )
      return;
    if (!reverse) {
      try {
        if (
          !plan ||
          !sameProposal(plan, proposal(text, plan.at)) ||
          plan.at.toDateString() !== new Date().toDateString() ||
          changes.some(
            (c) =>
              c.value?.kind === "task" &&
              c.value.remindAt &&
              c.value.remindAt > +plan.at &&
              c.value.remindAt <= Date.now(),
          )
        ) {
          reset();
          report(
            "The time or matching records changed. Preview your request again.",
          );
          return;
        }
      } catch {
        reset();
        report("Couldn’t verify the current records. Preview again.");
        return;
      }
    }
    const summary = reverse
      ? "Undo previous changes"
      : plan!.messages.join("\n");
    if (
      !confirm(
        "Confirm " +
          changes.length +
          " record changes?\n" +
          summary.slice(0, 900),
      )
    )
      return;
    locked.current = true;
    try {
      const results = await execute(
        changes,
        activity("Assistant", summary.slice(0, 40000), changes),
      );
      remember(
        reverse || changes.some((c) => c.value?.kind === "finance")
          ? undefined
          : results.map((before, i) => ({
              id: before.local.id,
              before,
              value: changes[i].before?.value ?? null,
            })),
      );
      report(
        (reverse ? "Undone" : "Saved locally") +
          " · " +
          results.length +
          (results.length === 1 ? " record\n" : " records\n") +
          summary,
      );
      set("");
      show(undefined);
    } catch (err) {
      report((err as Error).message);
    } finally {
      locked.current = false;
    }
  }
  const history = active(items, "activity")
    .filter((e) => e.value.origin === "Assistant")
    .sort((a, b) => b.value.updated - a.value.updated)
    .slice(0, 30);
  const response = result || plan?.messages.join(". ");
  function edit(value: string) {
    reset();
    set(value);
  }
  return (
    <div className="db assistant">
      <h2>Assistant</h2>
      <p className="sub">
        Ask in English. Check the preview before saving any changes.
      </p>
      <fieldset className="box command-box" disabled={busy}>
        <label className="sr-only" htmlFor="command">
          Message
        </label>
        <textarea
          id="command"
          dir="auto"
          rows={3}
          maxLength={4000}
          placeholder="Try “Remind me to call Sam tomorrow at 5 PM”"
          value={text}
          disabled={listening}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && text.trim()) {
              e.preventDefault();
              preview();
            }
          }}
          onChange={(e) => edit(e.target.value)}
        />
        {accounts.length > 0 && /\b(?:spent|expense)\b/i.test(text) && (
          <label>
            Expense account · {currency}
            <select
              disabled={listening}
              value={
                account || (accounts.length === 1 ? accounts[0].local.id : "")
              }
              onChange={(e) => {
                reset();
                select(e.target.value);
              }}
            >
              <option value="">Choose account</option>
              {accounts.map((a) => (
                <option key={a.local.id} value={a.local.id}>
                  {a.value.title}
                </option>
              ))}
            </select>
          </label>
        )}
        <div className="command-tools">
          <Voice
            append={!!text.trim()}
            listening={listening}
            onListening={listen}
            onText={(value) => {
              const next = text.trim() ? text.trim() + "\n" + value : value;
              set(next);
              preview(next);
            }}
          />
          {!listening && (
            <div className="command-actions">
              {text && <button onClick={() => edit("")}>Clear</button>}
              <button
                className="primary"
                disabled={!text.trim()}
                onClick={() => preview()}
              >
                Preview or search
              </button>
            </div>
          )}
        </div>
      </fieldset>
      {!listening && response && (
        <section className="box mt-3 reply" aria-live="polite">
          {plan && (
            <>
              <h3>
                {plan.blocked
                  ? "Check your request"
                  : plan.changes.length
                    ? "Review changes"
                    : "From your vault"}
              </h3>
              {plan.messages.map((m, i) => (
                <p key={i}>{m}</p>
              ))}
              {plan.sources.map((e) => (
                <div key={e.local.id}>
                  <button className="db-link" onClick={() => open(e)}>
                    {e.value?.title}
                    <ArrowUpRight size={16} />
                  </button>
                </div>
              ))}
              {plan.blocked ? (
                <p role="alert">
                  Nothing was saved. Edit your request and preview again.
                </p>
              ) : (
                plan.changes.length > 0 && (
                  <button
                    disabled={busy}
                    className="primary"
                    onClick={() => commit(plan.changes)}
                  >
                    Apply changes
                  </button>
                )
              )}
            </>
          )}
          {result && <p role="status">{result}</p>}
          {undo && (
            <button
              className="secondary"
              disabled={busy}
              onClick={() => commit(undo, true)}
            >
              Undo assistant changes
            </button>
          )}
          <Playback response={response} />
        </section>
      )}
      {!listening && (
        <fieldset disabled={busy} className="suggestions">
          {!text && (
            <div className="command-grid">
              {(
                [
                  [ListChecks, "Add a task to buy milk tomorrow"],
                  [CalendarClock, "What tasks do I have today?"],
                  [
                    NotebookPen,
                    "Take a note called Packing saying Bring shoes",
                  ],
                  [Search, "Show my notes about travel"],
                ] as const
              ).map(([Icon, x]) => (
                <button key={x} onClick={() => edit(x)}>
                  <Icon size={18} />
                  {x}
                </button>
              ))}
            </div>
          )}
          <details>
            <summary>Command examples</summary>
            <p className="help">
              Use the full title for existing items. Put separate requests on
              new lines. Selecting an example replaces your message.
            </p>
            {[
              "Move buy milk to Friday at five PM",
              "Mark buy milk as done",
              "Rename task buy milk to buy bread",
              "Delete the task buy milk",
              "Read my note Packing",
              "Update my note Packing to say Bring boots",
              "Add socks to my note Packing",
              "Delete my note Packing",
              "Move unfinished tasks to next Monday",
              "I spent 200 on food, completed my workout and remind me to study tomorrow at 8 PM",
              "I completed 30 push-ups",
              "Log habit: title",
              "Journal: today’s reflection",
              "Read my latest journal entry",
              "Plan my day",
              "Summarise my last seven days",
              "Search groceries",
            ].map((x) => (
              <div key={x}>
                <button className="db-link" onClick={() => edit(x)}>
                  {x}
                </button>
              </div>
            ))}
          </details>
        </fieldset>
      )}
      {history.length > 0 && (
        <>
          <h3 className="mt-5">Activity</h3>
          {history.map((e) => (
            <details key={e.local.id}>
              <summary>{e.value.title}</summary>
              <p className="whitespace-pre-wrap">{e.value.body}</p>
            </details>
          ))}
        </>
      )}
    </div>
  );
}
