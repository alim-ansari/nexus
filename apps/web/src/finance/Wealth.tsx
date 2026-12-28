import { Filters } from "../controls";
import "./styles.css";
import { useState } from "react";
import { Wallet, ArrowLeftRight, CalendarDays } from "lucide-react";
import type { LinkedItem, Vault } from "../../../../packages/schemas";
import {
  currencies,
  minor,
  type Currency,
} from "../../../../packages/schemas/finance";
import type { Entry } from "../store";
import type { Draft } from "../productivity/Editor";
import {
  balance,
  blank,
  budgetStatus,
  debts,
  fromPlan,
  label,
  ledger,
  nextDue,
  outstanding,
  posted,
  progress,
  schedules,
  stableId,
  today,
  totals,
  worth,
  type Line,
  type MoneyItem,
  type Section,
} from "./engine";
import { Form } from "./Form";
import { Reports } from "./Reports";
import { Exchange } from "./Exchange";
type Props = {
  items: Entry[];
  draft?: Draft;
  busy: boolean;
  currency: Currency;
  vault: Vault;
  owner: string;
  setCurrency: (c: Currency) => void;
  edit: (v: MoneyItem, e?: Entry) => void;
  close: () => void;
  save: (value: MoneyItem, e?: Entry) => void;
  dirty: () => void;
  insert: (rows: LinkedItem[]) => void;
};
const tabs = [
  "Overview",
  "Accounts",
  "Transactions",
  "Budgets",
  "Plans",
  "Reports",
  "CSV",
] as const;
type Tab = (typeof tabs)[number];
const pages: Record<Section, Tab> = {
  Account: "Accounts",
  Transaction: "Transactions",
  Budget: "Budgets",
  Plan: "Plans",
};
export default function Wealth({
  items,
  draft,
  busy,
  currency,
  vault,
  owner,
  setCurrency,
  edit,
  close,
  save,
  dirty,
  insert,
}: Props) {
  const initial = draft?.initial.kind === "finance" ? draft.initial : undefined;
  const [tab, go] = useState<Tab>(
    initial ? pages[initial.detail.type] : "Overview",
  );
  const [query, search] = useState("");
  const [problem, report] = useState("");
  const open: Props["edit"] = (value, entry) => {
    report("");
    edit(value, entry);
  };
  const unit = initial?.currency ?? currency;
  const lines = ledger(items, unit);
  const date = today();
  const all = posted(lines);
  const posts = all.filter((p) => p.date <= date);
  const t = totals(posts.filter((p) => p.date.startsWith(date.slice(0, 7))));
  const money = (n: bigint) => label(n, unit);
  const accounts = lines.filter((l) => l.value.detail.type === "Account");
  const transactions = lines
    .filter((l) => l.value.detail.type === "Transaction")
    .sort((a, b) =>
      a.value.detail.type === "Transaction" &&
      b.value.detail.type === "Transaction"
        ? b.value.detail.post.date.localeCompare(a.value.detail.post.date)
        : 0,
    );
  const plans = lines.filter((l) => l.value.detail.type === "Plan");
  const budgets = lines.filter((l) => l.value.detail.type === "Budget");
  const account = (id: string) =>
    accounts.find((l) => l.id === id)?.value.title ?? "Unavailable account";
  const conflict = items.some(
    (e) =>
      e.remote && (e.value?.kind === "finance" || e.other?.kind === "finance"),
  );
  const incomplete =
    transactions.filter(
      (l) =>
        l.value.detail.type === "Transaction" && !l.value.detail.post.voided,
    ).length !== all.length;
  const scheduled = transactions.flatMap((l) =>
    l.value.detail.type === "Transaction" && l.value.detail.post.due
      ? [l.value.detail.post]
      : [],
  );
  const paymentQueue = plans
    .flatMap((l) => {
      const d = l.value.detail;
      if (d.type !== "Plan" || d.closed) return [];
      const due = schedules.includes(d.goal)
        ? nextDue(l.id, d, scheduled)
        : debts.includes(d.goal) && outstanding(l.id, d, all) > 0n
          ? d.date
          : null;
      return due ? [{ l, due, d }] : [];
    })
    .sort((a, b) => a.due.localeCompare(b.due));
  const create = (type: Section) => {
    go(pages[type]);
    open(blank(type, unit));
  };
  function link(l: Line) {
    return (
      <button className="db-link" onClick={() => open(l.value, l.entry)}>
        {l.value.title}
      </button>
    );
  }
  function entry(l: Line) {
    const d = l.value.detail;
    switch (d.type) {
      case "Account":
        return (
          <div key={l.id} className="db-card">
            <Wallet size={18} />
            {link(l)}
            <strong>{money(balance(l.id, d.opening, posts))}</strong>
            <small>
              {d.account}
              {d.closed ? " · Closed" : ""}
            </small>
          </div>
        );
      case "Transaction": {
        const p = d.post;
        if (
          query &&
          ![
            l.value.title,
            l.value.body,
            p.flow,
            p.date,
            p.amount,
            p.category,
            account(p.from),
            p.to ? account(p.to) : "",
            ...p.splits.map((s) => s.category),
          ]
            .join(" ")
            .toLowerCase()
            .includes(query.toLowerCase())
        )
          return null;
        return (
          <div key={l.id} className="db-card db-line">
            <span>{p.date}</span>
            {link(l)}
            <span>
              {p.flow} · {account(p.from)}
              {p.to && " → " + account(p.to)}
            </span>
            <strong className="ml-auto">{money(minor(p.amount))}</strong>
            <small>
              {p.splits.length
                ? p.splits.map((s) => s.category + " " + s.amount).join(" / ")
                : p.category}{" "}
              {p.voided ? " · Voided" : p.date > date ? " · Future" : ""}
              {d.history.length ? " · Corrected" : ""}
              {d.receipt ? " · Receipt" : ""}
            </small>
          </div>
        );
      }
      case "Budget": {
        const b = budgetStatus(d, posts, date);
        return (
          <div key={l.id} className="db-card">
            {link(l)}
            <small>
              {d.period} · {d.category || "All categories"} · From {b.start}
            </small>
            {d.closed ? (
              "Stopped"
            ) : d.start > date ? (
              "Upcoming"
            ) : (
              <>
                <strong>{money(b.left)} remaining</strong>
                <progress
                  aria-label="Budget used"
                  max={100}
                  value={progress(b.used, b.available)}
                />
                <span>
                  {money(b.used)} spent of {money(b.available)}
                </span>
                {d.rollover && <small>Rollover {money(b.carry)}</small>}
                {b.left <= 0n ? (
                  <p role="alert">
                    {b.left < 0n ? "Over budget" : "Limit reached"}
                  </p>
                ) : b.used * 5n >= b.available * 4n ? (
                  <p role="status">At least 80% used</p>
                ) : null}
              </>
            )}
          </div>
        );
      }
      case "Plan": {
        const payment = paymentQueue.find((x) => x.l.id === l.id);
        return (
          <div className="db-card" key={l.id}>
            {link(l)}
            <small>
              {d.goal}
              {d.closed ? " · Stopped" : ""}
            </small>
            <strong>{money(minor(d.amount))}</strong>
            {!schedules.includes(d.goal) &&
              !["Asset", "Investment"].includes(d.goal) && (
                <progress
                  aria-label="Plan progress"
                  max={100}
                  value={progress(
                    minor(d.amount) - outstanding(l.id, d, posts),
                    minor(d.amount),
                  )}
                />
              )}
            {schedules.includes(d.goal) ? (
              <span>
                {d.repeat} · {payment?.due ?? (d.closed ? "Stopped" : "Posted")}
              </span>
            ) : (
              !["Asset", "Investment"].includes(d.goal) && (
                <span>
                  {money(outstanding(l.id, d, posts))} remaining · {d.date}
                </span>
              )
            )}
            {payment && (
              <button
                className="secondary"
                disabled={!accounts.length}
                onClick={() =>
                  open(
                    fromPlan(
                      l.id,
                      l.value,
                      d,
                      debts.includes(d.goal) ? all : scheduled,
                    ),
                  )
                }
              >
                {debts.includes(d.goal) ? "Record repayment" : "Review payment"}
              </button>
            )}
          </div>
        );
      }
    }
  }
  const grid = (list: Line[]) => (
    <div className="db-grid">{list.map(entry)}</div>
  );
  function screen() {
    switch (tab) {
      case "Accounts":
        return (
          <>
            <button className="primary" onClick={() => create("Account")}>
              New account
            </button>
            {grid(accounts)}
          </>
        );
      case "Transactions":
        return (
          <>
            <div className="db-line">
              <button
                className="primary"
                disabled={!accounts.length}
                onClick={() => create("Transaction")}
              >
                New transaction
              </button>
              <label>
                Filter transactions
                <input
                  type="search"
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
            </div>
            {transactions.map(entry)}
          </>
        );
      case "Budgets":
        return (
          <>
            <button className="primary" onClick={() => create("Budget")}>
              New budget
            </button>
            {grid(budgets)}
          </>
        );
      case "Plans":
        return (
          <>
            <button className="primary" onClick={() => create("Plan")}>
              New plan
            </button>
            <p className="help">
              Savings, assets, loans, bills, subscriptions and recurring
              transactions
            </p>
            {grid(plans)}
          </>
        );
      case "Reports":
        return <Reports posts={posts} currency={unit} />;
      case "CSV":
        if (incomplete || conflict)
          return (
            <p>Resolve conflicts and sync missing accounts before using CSV.</p>
          );
        return (
          <Exchange
            key={unit}
            lines={lines}
            currency={unit}
            owner={owner}
            vault={vault}
            insert={insert}
          />
        );
      case "Overview":
        return (
          <>
            <div className="db-grid balance-summary">
              <div className="db-card">
                <Wallet />
                <small>Net worth</small>
                <h3>{money(worth(lines, posts))}</h3>
              </div>
              <div className="db-card">
                <ArrowLeftRight />
                <small>Cash flow this month</small>
                <h3>{money(t.net)}</h3>
              </div>
              <div className="db-card">
                <CalendarDays />
                <small>Expenses this month</small>
                <h3>{money(t.expense)}</h3>
              </div>
            </div>
            <div className="db-line">
              {!!accounts.length && (
                <button
                  className="primary"
                  onClick={() => create("Transaction")}
                >
                  New transaction
                </button>
              )}
              <button className="secondary" onClick={() => create("Account")}>
                New account
              </button>
            </div>
            {grid(accounts)}
            <h3 className="mt-5">Upcoming payments</h3>
            {!paymentQueue.length && (
              <p className="help">Add a payment or subscription in Plans.</p>
            )}
            {paymentQueue.map(({ l, due, d }) => (
              <div key={l.id} className="db-card db-line">
                <span>
                  {due < date ? "Overdue · " : ""}
                  {due}
                </span>
                {link(l)}
                <span>{d.goal}</span>
                <strong>
                  {money(
                    debts.includes(d.goal)
                      ? outstanding(l.id, d, all)
                      : minor(d.amount),
                  )}
                </strong>
              </div>
            ))}
            {transactions
              .filter(
                (l) =>
                  l.value.detail.type === "Transaction" &&
                  !l.value.detail.post.voided &&
                  l.value.detail.post.date > date,
              )
              .map(entry)}
            <h3 className="mt-5">Active budgets</h3>
            {grid(
              budgets.filter(
                (l) =>
                  l.value.detail.type === "Budget" && !l.value.detail.closed,
              ),
            )}
          </>
        );
    }
  }
  async function submit(value: MoneyItem) {
    if (
      value.detail.type === "Account" &&
      accounts.some(
        (a) =>
          a.id !== draft?.entry?.local.id &&
          a.value.title.toLowerCase() === value.title.toLowerCase(),
      )
    ) {
      report("Use a unique account name.");
      return;
    }
    if (
      !draft?.entry &&
      value.detail.type === "Transaction" &&
      value.detail.post.due
    ) {
      const p = value.detail.post;
      const schedule = plans.find((l) => l.id === p.planId)?.value.detail;
      if (
        schedule?.type !== "Plan" ||
        schedule.closed ||
        nextDue(p.planId!, schedule, scheduled) !== p.due
      ) {
        report("The payment schedule changed. Reopen the plan.");
        return;
      }
      const id = await stableId(
        owner,
        JSON.stringify(["due", schedule.scheduleKey, p.planId, p.due]),
      );
      if (items.some((e) => e.local.id === id)) {
        report(
          "This payment already exists. Check Transactions for voided payments.",
        );
        return;
      }
      insert([{ id, value }]);
    } else save(value, draft?.entry);
  }
  return (
    <fieldset className="db wealth" disabled={busy}>
      {problem && initial && <p role="alert">{problem}</p>}
      {initial ? (
        <Form
          key={draft?.entry?.local.operation ?? "new"}
          initial={initial}
          id={draft?.entry?.local.id}
          lines={lines}
          submit={submit}
          close={close}
          dirty={dirty}
          vault={vault}
        />
      ) : (
        <>
          <div className="area-head">
            <h2>Wealth</h2>
            <label>
              Default currency
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as Currency)}
              >
                {currencies.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="help">
            Showing only {currency} · Balances through {date} · Manual tracking
            only
          </p>
          {(conflict || incomplete) && (
            <p role="alert">
              Totals are incomplete. Check sync and resolve conflicts before
              relying on balances.
            </p>
          )}
          <Filters value={tab}>
            {tabs.map((x) => (
              <button key={x} aria-pressed={tab === x} onClick={() => go(x)}>
                {x}
              </button>
            ))}
          </Filters>
          {!accounts.length && (
            <p className="help">
              Start with an account in {currency}. Never enter banking
              passwords, PINs or card security codes.
            </p>
          )}
          {screen()}
        </>
      )}
    </fieldset>
  );
}
