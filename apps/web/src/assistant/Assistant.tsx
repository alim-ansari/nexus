import { useRef, useState } from "react";
import type { Currency } from "../../../../packages/schemas/finance";
import type { LinkedItem } from "../../../../packages/schemas";
import type { PendingChange, Entry } from "../store";
import { active } from "../planning/engine";
import { review, activity, type Review } from "./commands";
import { Voice } from "./Voice";
import { Local } from "./Local";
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
  const [account, select] = useState("");
  const [plan, show] = useState<Review>();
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
  function preview() {
    reset();
    try {
      show(
        review(
          text,
          items,
          currency,
          account || (accounts.length === 1 ? accounts[0].local.id : ""),
        ),
      );
    } catch (err) {
      report((err as Error).message);
    }
  }
  async function commit(changes: PendingChange[], reverse = false) {
    if (locked.current || !changes.length) return;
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
          " records\n" +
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
  return (
    <div className="db">
      <h2>Assistant</h2>
      <p className="sub">On-device commands and search</p>
      <fieldset className="box" disabled={busy}>
        <label>
          Message
          <textarea
            dir="auto"
            rows={4}
            maxLength={4000}
            placeholder={"Task: collect package tomorrow\nNote: bring receipts"}
            value={text}
            onChange={(e) => {
              reset();
              set(e.target.value);
            }}
          />
        </label>
        {accounts.length > 0 && (
          <label>
            Expense account · {currency}
            <select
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
        <button className="primary" disabled={!text.trim()} onClick={preview}>
          Preview or search
        </button>
        <details>
          <summary>Command examples</summary>
          <p>
            Separate commands with a new line. Use exact names for existing
            items.
          </p>
          {[
            "Remind me to call tomorrow at 5 PM",
            "I spent ₹200 on food, completed my workout and remind me to study Arabic tomorrow at 8 PM",
            "I completed 30 push-ups",
            "Complete task: title",
            "Move unfinished tasks to next Monday",
            "Delete note: title",
            "Log habit: title",
            "Journal: today’s reflection",
            "What tasks do I have tomorrow?",
            "Read my latest journal entry",
            "Plan my day",
            "Summarise my last seven days",
            "Search groceries",
          ].map((x) => (
            <div key={x}>
              <button
                className="db-link"
                onClick={() => {
                  reset();
                  set(x);
                }}
              >
                {x}
              </button>
            </div>
          ))}
        </details>
        <Voice
          append={(s) => {
            reset();
            set((old) => (old + " " + s).trim());
          }}
          response={result || plan?.messages.join(". ") || ""}
        />
        <Local text={text} />
      </fieldset>
      {plan && (
        <div className="box mt-3">
          <h3>{plan.changes.length ? "Review changes" : "From your vault"}</h3>
          {plan.messages.map((m, i) => (
            <p key={i}>{m}</p>
          ))}
          {plan.sources.map((e) => (
            <div key={e.local.id}>
              <button className="db-link" onClick={() => open(e)}>
                {e.value?.title}
              </button>
            </div>
          ))}
          {plan.blocked ? (
            <p role="alert">
              Resolve the issues above and preview again. Nothing was saved.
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
        </div>
      )}
      {result && (
        <p role="status" className="whitespace-pre-wrap">
          {result}
        </p>
      )}
      {undo && (
        <button
          className="secondary"
          disabled={busy}
          onClick={() => commit(undo, true)}
        >
          Undo assistant changes
        </button>
      )}
      <h3 className="mt-5">Activity</h3>
      {active(items, "activity")
        .filter((e) => e.value.origin === "Assistant")
        .slice(0, 30)
        .map((e) => (
          <details key={e.local.id}>
            <summary>{e.value.title}</summary>
            <p className="whitespace-pre-wrap">{e.value.body}</p>
          </details>
        ))}
    </div>
  );
}
