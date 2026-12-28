import { useRef, useState } from "react";
import { triggers, effects } from "../../../../packages/schemas/actions";
import { item } from "../../../../packages/schemas";
import type { Currency } from "../../../../packages/schemas/finance";
import type { Entry } from "../store";
import { active } from "../planning/engine";
import { blankRule, eligible, type Rule } from "./rules";
export default function Rules({
  items,
  device,
  currency,
  save,
  busy,
}: {
  items: Entry[];
  device: string;
  currency: Currency;
  save: (r: Rule, e?: Entry) => void;
  busy: boolean;
}) {
  const editor = useRef<HTMLDetailsElement>(null);
  const rules = active(items, "rule");
  const [r, set] = useState(blankRule);
  const [current, edit] = useState<Entry>();
  const [error, report] = useState("");
  const update = (patch: Partial<Rule>) => {
    set({ ...r, ...patch });
    report("");
  };
  const task = ["Task completed", "Task overdue", "Postponed task"].includes(
    r.trigger,
  );
  const finance = ["Budget threshold", "Expense created"].includes(r.trigger);
  const schedule = ["Date", "Daily", "Weekly", "Monthly"].includes(r.trigger);
  const preview = /^\d{1,12}(?:\.\d{1,2})?$/.test(r.threshold)
    ? eligible(r, items, Date.now(), currency)
    : [];
  function submit() {
    const result = item.safeParse({ ...r, updated: Date.now() });
    if (!result.success || result.data.kind !== "rule") {
      report("Complete the name, action text and conditions.");
      return;
    }
    if (r.effect === "Log habit" && !r.target) {
      report("Select a habit.");
      return;
    }
    if (r.effect === "Add tag" && r.content.length > 40) {
      report("Tags allow 40 characters.");
      return;
    }
    save({ ...result.data, enabled: false, runner: null }, current);
    set(blankRule());
    edit(undefined);
  }
  return (
    <fieldset disabled={busy} className="db">
      <h2>Automations</h2>
      <p className="help">
        Rules run only while this vault is unlocked on the device where you
        enabled them. Saving edits pauses the rule. Times are local. Financial
        conditions use the current default currency.
      </p>
      {rules.map((e) => (
        <div key={e.local.id} className="db-card">
          <strong>{e.value.title}</strong>
          <p>
            {e.value.trigger} → {e.value.effect} · {e.value.content}
          </p>
          <div className="db-line">
            <button
              className="secondary"
              onClick={() => {
                const enable = !e.value.enabled;
                if (
                  enable &&
                  !confirm(
                    "Enable this rule on this device? Matching actions will be saved automatically.",
                  )
                )
                  return;
                save(
                  {
                    ...e.value,
                    enabled: enable,
                    runner: enable ? device : null,
                    since: Date.now(),
                    updated: Date.now(),
                  },
                  e,
                );
              }}
            >
              {e.value.enabled ? "Disable" : "Enable"}
            </button>
            {e.value.enabled && e.value.runner !== device && (
              <small>Enabled on another device</small>
            )}
            <button
              onClick={() => {
                if (editor.current) {
                  editor.current.open = true;
                  editor.current.scrollIntoView({ block: "start" });
                }
                edit(e);
                set(e.value);
                report("");
              }}
            >
              Edit rule
            </button>
            <button
              onClick={() => {
                if (confirm("Archive this rule?"))
                  save({ ...e.value, archived: true, enabled: false }, e);
              }}
            >
              Archive rule
            </button>
          </div>
        </div>
      ))}
      <details
        className="box options rule-editor"
        ref={editor}
        open={!!current || !rules.length}
      >
        <summary>{current ? "Edit rule" : "New rule"}</summary>
        <label>
          Rule name
          <input
            value={r.title}
            maxLength={160}
            onChange={(e) => update({ title: e.target.value })}
          />
        </label>
        <div className="db-line">
          <label>
            Trigger
            <select
              value={r.trigger}
              onChange={(e) =>
                update({
                  trigger: e.target.value as Rule["trigger"],
                  effect: "Create task",
                  threshold: e.target.value === "Budget threshold" ? "80" : "0",
                  category: "",
                  contains: "",
                  priority: "Any",
                })
              }
            >
              {triggers.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          {schedule ? (
            <>
              <label>
                First date
                <input
                  type="date"
                  value={r.date}
                  onChange={(e) => update({ date: e.target.value })}
                />
              </label>
              <label>
                At or after
                <input
                  type="time"
                  value={r.time}
                  onChange={(e) => update({ time: e.target.value })}
                />
              </label>
            </>
          ) : (
            <label>
              Title contains
              <input
                value={r.contains}
                onChange={(e) => update({ contains: e.target.value })}
              />
            </label>
          )}
          {task && (
            <label>
              Priority
              <select
                value={r.priority}
                onChange={(e) =>
                  update({ priority: e.target.value as Rule["priority"] })
                }
              >
                {["Any", "High", "Normal", "Low"].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          )}
          {finance && (
            <label>
              Category equals
              <input
                value={r.category}
                onChange={(e) => update({ category: e.target.value })}
              />
            </label>
          )}
          {(finance || r.trigger === "Postponed task") && (
            <label>
              {r.trigger === "Budget threshold"
                ? "Percent used"
                : finance
                  ? "Amount above"
                  : "Postponements"}
              <input
                value={r.threshold}
                onChange={(e) => update({ threshold: e.target.value })}
              />
            </label>
          )}
        </div>
        <div className="db-line">
          <label>
            Action
            <select
              value={r.effect}
              onChange={(e) =>
                update({ effect: e.target.value as Rule["effect"] })
              }
            >
              {effects
                .filter(
                  (x) =>
                    task ||
                    !["Move task", "Add tag", "Archive task"].includes(x),
                )
                .map((x) => (
                  <option key={x}>{x}</option>
                ))}
            </select>
          </label>
          <label>
            Action text
            <input
              maxLength={160}
              value={r.content}
              onChange={(e) => update({ content: e.target.value })}
            />
          </label>
          {r.effect === "Log habit" && (
            <label>
              Habit
              <select
                value={r.target ?? ""}
                onChange={(e) => update({ target: e.target.value || null })}
              >
                <option value="">Choose…</option>
                {active(items, "habit").map((h) => (
                  <option key={h.local.id} value={h.local.id}>
                    {h.value.title}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <p className="help">
          Move task sets tomorrow as the due date. Reminders fire in one hour.
          Notify creates a due inbox reminder. Log habit records the target if
          the day is empty.
        </p>
        <details>
          <summary>Dry run · {preview.length} matches</summary>
          {preview.slice(0, 10).map((x) => (
            <p key={x.event}>
              {x.source?.value?.title ?? x.event} → {r.effect} · {r.content}
            </p>
          ))}
          <p>Preview only. Previously handled events will be skipped.</p>
        </details>
        {error && <p role="alert">{error}</p>}
        <div className="db-line">
          <button className="primary" onClick={submit}>
            Save paused rule
          </button>
          {current && (
            <button
              onClick={() => {
                set(blankRule());
                edit(undefined);
              }}
            >
              Cancel
            </button>
          )}
        </div>
      </details>
      <h3>Run history</h3>
      {active(items, "activity")
        .filter((e) => e.value.origin === "Automation")
        .slice(0, 50)
        .map((x) => (
          <div className="db-card" key={x.local.id}>
            {x.value.title} · {x.value.body}
          </div>
        ))}
    </fieldset>
  );
}
