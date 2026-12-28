import { useState } from "react";
import type { Vault } from "../../../../packages/schemas";
import { isFile } from "../../../../packages/schemas/collections";
import {
  accountKinds,
  goals,
  flows,
  periods,
  type Posting,
  type Detail,
} from "../../../../packages/schemas/finance";
import { Attachment } from "../Attachment";
import {
  debts,
  schedules,
  validated,
  type Line,
  type MoneyItem,
} from "./engine";
const opts = (list: readonly string[]) =>
  list.map((s) => <option key={s}>{s}</option>);
export function Form({
  initial,
  id,
  lines,
  submit,
  close,
  dirty,
  vault,
}: {
  initial: MoneyItem;
  id?: string;
  lines: Line[];
  submit: (value: MoneyItem) => void;
  close: () => void;
  dirty: () => void;
  vault: Vault;
}) {
  const [v, set] = useState(initial);
  const [error, report] = useState("");
  const [pending, load] = useState(0);
  const d = v.detail;
  const change = (detail: Detail) => {
    dirty();
    set((old) => ({ ...old, detail }));
  };
  const accounts = lines.filter((l) => l.value.detail.type === "Account");
  function check(value: MoneyItem) {
    try {
      const next = validated(value, lines, id ? initial : undefined, id);
      const data = next.detail;
      if (data.type === "Transaction") {
        const p = data.post;
        const plan = lines.find((l) => l.id === p.planId)?.value.detail;
        if (plan?.type === "Plan" && debts.includes(plan.goal) && !p.voided) {
          const expected = plan.goal === "Money lent" ? "Income" : "Expense";
          if (p.flow !== expected)
            throw Error("Repayments require " + expected + ".");
        }
        const account = (id: string) =>
          accounts.find((l) => l.id === id)?.value.title;
        if (
          !confirm(
            (p.voided ? "Void" : id ? "Correct" : "Post") +
              " " +
              p.flow.toLowerCase() +
              " · " +
              v.currency +
              " " +
              p.amount +
              " · " +
              account(p.from) +
              (p.to ? " → " + account(p.to) : "") +
              "?",
          )
        )
          return;
      }
      submit(next);
    } catch (err) {
      report((err as Error).message);
    }
  }
  function postFields(tx: Extract<Detail, { type: "Transaction" }>) {
    const p = tx.post;
    const update = (patch: Partial<Posting>) =>
      change({ ...tx, post: { ...p, ...patch } });
    const selectAccount = (key: "from" | "to") => (
      <label>
        {key === "from" ? "Account" : "Destination account"}
        <select
          required
          value={p[key] ?? ""}
          onChange={(e) => update({ [key]: e.target.value })}
        >
          <option value="">Choose account</option>
          {accounts.map((a) => (
            <option
              key={a.id}
              value={a.id}
              disabled={
                a.value.detail.type === "Account" &&
                a.value.detail.closed &&
                a.id !== p[key]
              }
            >
              {a.value.title}
            </option>
          ))}
        </select>
      </label>
    );
    const linked = lines.find((l) => l.id === p.planId);
    return (
      <>
        {p.planId && (
          <p>
            Linked to {linked?.value.title ?? "unavailable plan"}{" "}
            {p.due && " · due " + p.due}
          </p>
        )}
        <div className="db-line">
          <label>
            Transaction type
            <select
              disabled={!!p.planId}
              value={p.flow}
              onChange={(e) =>
                update({
                  flow: e.target.value as Posting["flow"],
                  to: null,
                  splits: [],
                })
              }
            >
              {opts(flows)}
            </select>
          </label>
          <label>
            Transaction date
            <input
              required
              type="date"
              value={p.date}
              onChange={(e) => update({ date: e.target.value })}
            />
          </label>
        </div>
        <div className="db-line">
          {selectAccount("from")}
          {p.flow === "Transfer" && selectAccount("to")}
          <label>
            Amount
            <input
              required
              inputMode="decimal"
              placeholder="0.00"
              value={p.amount}
              onChange={(e) => update({ amount: e.target.value })}
            />
          </label>
        </div>
        {p.flow !== "Transfer" && !p.splits.length && (
          <label>
            Category
            <input
              maxLength={80}
              value={p.category}
              onChange={(e) => update({ category: e.target.value })}
            />
          </label>
        )}
        {["Expense", "Refund"].includes(p.flow) && (
          <>
            {p.splits.map((part, i) => (
              <div className="db-line" key={i}>
                {(["category", "amount"] as const).map((k) => (
                  <label key={k}>
                    Split {k} {i + 1}
                    <input
                      required
                      value={part[k]}
                      onChange={(e) =>
                        update({
                          splits: p.splits.map((s, j) =>
                            j === i ? { ...s, [k]: e.target.value } : s,
                          ),
                        })
                      }
                    />
                  </label>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    update({ splits: p.splits.filter((_, j) => j !== i) })
                  }
                >
                  Remove split
                </button>
              </div>
            ))}
            <button
              type="button"
              className="secondary"
              disabled={p.splits.length >= 30}
              onClick={() =>
                update({ splits: [...p.splits, { category: "", amount: "" }] })
              }
            >
              Add split
            </button>
          </>
        )}
        <details open={!!tx.receipt}>
          <summary>Receipt</summary>
          {!id || !tx.receipt ? (
            <Attachment
              name="Receipt"
              vault={vault}
              value={tx.receipt ?? undefined}
              loading={(n) => load((old) => old + n)}
              set={(file) =>
                change({ ...tx, receipt: isFile(file) ? file : null })
              }
            />
          ) : (
            <Attachment
              name="Original receipt"
              vault={vault}
              value={tx.receipt}
              readOnly
              loading={() => {}}
              set={() => {}}
            />
          )}
        </details>
        {tx.history.length > 0 && (
          <details>
            <summary>Correction history ({tx.history.length})</summary>
            {tx.history.map((h, i) => (
              <div className="db-field" key={i}>
                <strong>
                  {new Date(h.updated).toLocaleString()} · {h.title}
                </strong>
                <p>{h.body}</p>
                <pre className="whitespace-pre-wrap">
                  {JSON.stringify(h.post, null, 2)}
                </pre>
              </div>
            ))}
          </details>
        )}
      </>
    );
  }
  function fields() {
    switch (d.type) {
      case "Transaction":
        return postFields(d);
      case "Account":
        return (
          <>
            <div className="db-line">
              <label>
                Account type
                <select
                  value={d.account}
                  onChange={(e) =>
                    change({
                      ...d,
                      account: e.target.value as typeof d.account,
                    })
                  }
                >
                  {opts(accountKinds)}
                </select>
              </label>
              <label>
                Opening balance
                <input
                  required
                  disabled={!!id}
                  inputMode="decimal"
                  value={d.opening}
                  onChange={(e) => change({ ...d, opening: e.target.value })}
                />
              </label>
            </div>
            <p className="help">
              Use a negative balance for debt. Correct balances with
              adjustments.
            </p>
          </>
        );
      case "Budget":
        return (
          <>
            <div className="db-line">
              <label>
                Limit
                <input
                  required
                  inputMode="decimal"
                  value={d.amount}
                  onChange={(e) => change({ ...d, amount: e.target.value })}
                />
              </label>
              <label>
                Period
                <select
                  value={d.period}
                  onChange={(e) =>
                    change({ ...d, period: e.target.value as typeof d.period })
                  }
                >
                  {opts(periods)}
                </select>
              </label>
              <label>
                Start date
                <input
                  type="date"
                  required
                  value={d.start}
                  onChange={(e) => change({ ...d, start: e.target.value })}
                />
              </label>
            </div>
            <label>
              Category
              <input
                placeholder="All categories"
                maxLength={80}
                value={d.category}
                onChange={(e) => change({ ...d, category: e.target.value })}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={d.rollover}
                onChange={(e) => change({ ...d, rollover: e.target.checked })}
              />{" "}
              Carry unused amounts and overspending forward
            </label>
          </>
        );
      case "Plan":
        return (
          <>
            <div className="db-line">
              <label>
                Plan type
                <select
                  disabled={!!id}
                  value={d.goal}
                  onChange={(e) =>
                    change({
                      ...d,
                      goal: e.target.value as typeof d.goal,
                      repeat: [
                        "Subscription",
                        "Instalment",
                        "Recurring income",
                        "Recurring expense",
                        "Recurring transfer",
                      ].includes(e.target.value)
                        ? "Monthly"
                        : "Once",
                      saved: "0",
                    })
                  }
                >
                  {opts(goals)}
                </select>
              </label>
              <label>
                Amount
                <input
                  required
                  inputMode="decimal"
                  value={d.amount}
                  onChange={(e) => change({ ...d, amount: e.target.value })}
                />
              </label>
              {!["Asset", "Investment"].includes(d.goal) && (
                <label>
                  Due date
                  <input
                    required
                    type="date"
                    value={d.date}
                    onChange={(e) => change({ ...d, date: e.target.value })}
                  />
                </label>
              )}
            </div>
            {schedules.includes(d.goal) ? (
              <div className="db-line">
                <label>
                  Repeat
                  <select
                    value={d.repeat}
                    onChange={(e) =>
                      change({
                        ...d,
                        repeat: e.target.value as typeof d.repeat,
                      })
                    }
                  >
                    {opts(["Once", ...periods])}
                  </select>
                </label>
                <label>
                  Category
                  <input
                    value={d.category}
                    maxLength={80}
                    onChange={(e) => change({ ...d, category: e.target.value })}
                  />
                </label>
              </div>
            ) : (
              !["Asset", "Investment"].includes(d.goal) && (
                <label>
                  {debts.includes(d.goal)
                    ? "Previously repaid"
                    : "Saved so far"}
                  <input
                    inputMode="decimal"
                    required
                    value={d.saved}
                    onChange={(e) => change({ ...d, saved: e.target.value })}
                  />
                </label>
              )
            )}
            <p className="help">
              Track only assets and debts outside your accounts. Saving progress
              is tracked manually. Schedules require confirmation to post.
            </p>
          </>
        );
    }
  }
  return (
    <form
      className="box"
      onSubmit={(e) => {
        e.preventDefault();
        if (!pending) check(v);
      }}
    >
      <h2>
        {id ? "Edit" : "New"} {d.type.toLowerCase()} · {v.currency}
      </h2>
      <label>
        Name
        <input
          required
          maxLength={160}
          value={v.title}
          onChange={(e) => set({ ...v, title: e.target.value })}
        />
      </label>
      {fields()}
      <details open={!!initial.body}>
        <summary>Description</summary>
        <label>
          Description
          <textarea
            rows={2}
            maxLength={2000}
            value={v.body}
            onChange={(e) => set({ ...v, body: e.target.value })}
          />
        </label>
      </details>
      {d.type !== "Transaction" && id && (
        <label>
          <input
            type="checkbox"
            checked={d.closed}
            onChange={(e) => change({ ...d, closed: e.target.checked })}
          />{" "}
          {d.type === "Account"
            ? "Close account to new transactions"
            : "Stop tracking"}
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <div className="db-line">
        <button disabled={pending > 0} className="primary">
          {id && d.type === "Transaction"
            ? "Save correction"
            : "Save " + d.type.toLowerCase()}
        </button>
        <button type="button" onClick={close}>
          Cancel
        </button>
        {id && initial.detail.type === "Transaction" && (
          <button
            type="button"
            onClick={() => {
              const t = initial.detail;
              if (t.type === "Transaction")
                check({
                  ...initial,
                  detail: { ...t, post: { ...t.post, voided: !t.post.voided } },
                });
            }}
          >
            {initial.detail.post.voided
              ? "Reinstate transaction"
              : "Void transaction"}
          </button>
        )}
      </div>
    </form>
  );
}
