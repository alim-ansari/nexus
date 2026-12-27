import {
  addDays,
  addMonths,
  addYears,
  parseISO,
  format,
  differenceInCalendarDays,
  differenceInCalendarMonths,
  differenceInCalendarYears,
} from "date-fns";
import { item, type RecordOf } from "../../../../packages/schemas";
import {
  minor,
  decimal,
  type Posting,
  type Budget,
  type Currency,
  type Plan,
  type Detail,
} from "../../../../packages/schemas/finance";
import type { Entry } from "../store";
export type MoneyItem = RecordOf<"finance">;
export type Line = { id: string; value: MoneyItem; entry?: Entry };
export type Section = Detail["type"];
export const day = (date: Date) => format(date, "yyyy-MM-dd");
export const today = () => day(new Date());
export const label = (n: bigint, c: Currency) => c + " " + decimal(n);
export const sum = (values: bigint[]) => values.reduce((a, b) => a + b, 0n);
export function blank(
  type: Section,
  currency: Currency,
  date = today(),
): MoneyItem {
  const detail: Detail =
    type === "Account"
      ? {
          type,
          opening: "0",
          account: "Bank",
          importKey: crypto.randomUUID(),
          closed: false,
        }
      : type === "Budget"
        ? {
            type,
            period: "Monthly",
            start: date.slice(0, 7) + "-01",
            amount: "",
            category: "",
            rollover: false,
            closed: false,
          }
        : type === "Plan"
          ? {
              type,
              goal: "Savings goal",
              scheduleKey: crypto.randomUUID(),
              date,
              amount: "",
              saved: "0",
              category: "",
              repeat: "Once",
              closed: false,
            }
          : {
              type,
              post: {
                date,
                amount: "",
                flow: "Expense",
                from: "",
                to: null,
                category: "",
                splits: [],
                planId: null,
                due: null,
                voided: false,
              },
              receipt: null,
              history: [],
            };
  return {
    kind: "finance",
    schema: 2,
    currency,
    detail,
    title: "",
    body: "",
    updated: Date.now(),
    archived: false,
    remindAt: null,
    tags: [],
  };
}
export function ledger(items: Entry[], currency: Currency) {
  return items.flatMap((entry) =>
    !entry.remote &&
    entry.value?.kind === "finance" &&
    entry.value.currency === currency
      ? [{ id: entry.local.id, value: entry.value, entry }]
      : [],
  );
}
export function validAccounts(lines: Line[], p: Posting, currency: Currency) {
  return [p.from, ...(p.to ? [p.to] : [])].every((id) =>
    lines.some(
      (l) =>
        l.id === id &&
        l.value.currency === currency &&
        l.value.detail.type === "Account",
    ),
  );
}
export function validated(
  value: MoneyItem,
  lines: Line[],
  previous?: MoneyItem,
  editId?: string,
) {
  const d = value.detail;
  if (d.type === "Transaction") {
    if (!validAccounts(lines, d.post, value.currency))
      throw Error("Choose accounts in this currency.");
    if (d.post.planId && !d.post.due && !d.post.voided) {
      const plan = lines.find((l) => l.id === d.post.planId)?.value.detail;
      if (plan?.type !== "Plan" || !debts.includes(plan.goal))
        throw Error("Check the linked loan.");
      const remaining = outstanding(
        d.post.planId,
        plan,
        posted(lines.filter((l) => l.id !== editId)),
      );
      if (minor(d.post.amount) > remaining)
        throw Error("Repayment exceeds the outstanding balance.");
    }
    if (
      d.post.due &&
      lines.some(
        (l) =>
          l.id !== editId &&
          l.value.detail.type === "Transaction" &&
          l.value.detail.post.planId === d.post.planId &&
          l.value.detail.post.due === d.post.due &&
          !l.value.detail.post.voided,
      )
    )
      throw Error("This occurrence has already been posted.");
    if (previous?.detail.type === "Transaction") {
      const { title, body, updated } = previous;
      value = {
        ...value,
        detail: {
          ...d,
          history: [
            ...previous.detail.history,
            { title, body, updated, post: previous.detail.post },
          ],
        },
      };
    }
  }
  const parsed = item.safeParse({ ...value, updated: Date.now() });
  if (!parsed.success) throw Error(parsed.error.issues[0].message);
  if (parsed.data.kind !== "finance") throw Error("Invalid record.");
  if (new TextEncoder().encode(JSON.stringify(parsed.data)).length > 299980)
    throw Error("Record exceeds the encrypted size limit.");
  const data = parsed.data.detail;
  if (
    data.type === "Plan" &&
    debts.includes(data.goal) &&
    outstanding(editId ?? "", data, posted(lines)) < 0n
  )
    throw Error("The debt is smaller than the recorded repayments.");
  return parsed.data;
}
export function posted(lines: Line[]) {
  const accounts = new Map(
    lines
      .filter((l) => l.value.detail.type === "Account")
      .map((l) => [l.id, l.value.currency]),
  );
  return lines.flatMap((l) => {
    const d = l.value.detail;
    return d.type === "Transaction" &&
      !d.post.voided &&
      accounts.get(d.post.from) === l.value.currency &&
      (!d.post.to || accounts.get(d.post.to) === l.value.currency)
      ? [d.post]
      : [];
  });
}
export function balance(id: string, opening: string, posts: Posting[]) {
  let n = minor(opening);
  for (const p of posts) {
    const amount = minor(p.amount);
    if (p.from === id)
      n += p.flow === "Transfer" || p.flow === "Expense" ? -amount : amount;
    if (p.to === id) n += amount;
  }
  return n;
}
export function totals(posts: Posting[]) {
  let income = 0n,
    expense = 0n,
    adjustments = 0n;
  const categories = new Map<string, bigint>();
  for (const p of posts) {
    if (p.flow === "Transfer") continue;
    if (p.flow === "Income") {
      income += minor(p.amount);
      continue;
    }
    if (p.flow === "Adjustment") {
      adjustments += minor(p.amount);
      continue;
    }
    for (const part of p.splits.length ? p.splits : [p]) {
      const name = part.category || "Uncategorised",
        amount = minor(part.amount) * (p.flow === "Refund" ? -1n : 1n);
      expense += amount;
      categories.set(name, (categories.get(name) ?? 0n) + amount);
    }
  }
  return { income, expense, adjustments, categories, net: income - expense };
}
export function cycle(start: string, period: Plan["repeat"], i: number) {
  const base = parseISO(start);
  return day(
    period === "Yearly"
      ? addYears(base, i)
      : period === "Monthly"
        ? addMonths(base, i)
        : addDays(base, period === "Weekly" ? 7 * i : i),
  );
}
export function budgetStatus(b: Budget, posts: Posting[], asOf: string) {
  const a = parseISO(asOf),
    s = parseISO(b.start);
  let index = Math.max(
    0,
    b.period === "Yearly"
      ? differenceInCalendarYears(a, s)
      : b.period === "Monthly"
        ? differenceInCalendarMonths(a, s)
        : Math.floor(
            differenceInCalendarDays(a, s) / (b.period === "Weekly" ? 7 : 1),
          ),
  );
  if (index && cycle(b.start, b.period, index) > asOf) index--;
  const start = cycle(b.start, b.period, index);
  const spend = (list: Posting[]) => {
    const t = totals(list);
    return b.category ? (t.categories.get(b.category) ?? 0n) : t.expense;
  };
  const carry = b.rollover
    ? minor(b.amount) * BigInt(index) -
      spend(posts.filter((p) => p.date >= b.start && p.date < start))
    : 0n;
  const available = minor(b.amount) + carry;
  const used = spend(posts.filter((p) => p.date >= start && p.date <= asOf));
  return { start, carry, available, used, left: available - used };
}
export const debts = ["Money borrowed", "Money lent", "Liability"];
export const schedules = [
  "Planned purchase",
  "Planned expense",
  "Subscription",
  "Bill",
  "Renewal",
  "Instalment",
  "Recurring income",
  "Recurring expense",
  "Recurring transfer",
];
export function outstanding(id: string, d: Plan, posts: Posting[]) {
  return (
    minor(d.amount) -
    minor(d.saved) -
    sum(posts.filter((p) => p.planId === id).map((p) => minor(p.amount)))
  );
}
export function worth(lines: Line[], posts: Posting[]) {
  return sum(
    lines.map((l) => {
      const d = l.value.detail;
      if (d.type === "Account") return balance(l.id, d.opening, posts);
      if (d.type !== "Plan" || d.closed) return 0n;
      if (debts.includes(d.goal))
        return (
          outstanding(l.id, d, posts) * (d.goal === "Money lent" ? 1n : -1n)
        );
      return ["Asset", "Investment"].includes(d.goal) ? minor(d.amount) : 0n;
    }),
  );
}
export function nextDue(id: string, d: Plan, posts: Posting[]) {
  const dates = new Set(posts.filter((p) => p.planId === id).map((p) => p.due));
  let i = 0;
  while (dates.has(cycle(d.date, d.repeat, i))) {
    if (d.repeat === "Once") return null;
    i++;
  }
  return cycle(d.date, d.repeat, i);
}
export function fromPlan(id: string, v: MoneyItem, d: Plan, posts: Posting[]) {
  const due = debts.includes(d.goal) ? null : nextDue(id, d, posts);
  const t = blank("Transaction", v.currency, due ?? today());
  t.title = v.title;
  if (t.detail.type === "Transaction") {
    t.detail.post = {
      ...t.detail.post,
      flow: ["Money lent", "Recurring income"].includes(d.goal)
        ? "Income"
        : d.goal === "Recurring transfer"
          ? "Transfer"
          : "Expense",
      amount: due ? d.amount : decimal(outstanding(id, d, posts)),
      planId: id,
      due,
      category: d.category || d.goal,
    };
  }
  return t;
}
// Stable operation target for retries and two devices posting the same due date.
export async function stableId(owner: string, key: string) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(["finance", owner, key])),
  );
  const bytes = new Uint8Array(hash).slice(0, 16);
  bytes[6] = (bytes[6] & 15) | 128;
  bytes[8] = (bytes[8] & 63) | 128;
  return Array.from(
    bytes,
    (v, i) =>
      ([4, 6, 8, 10].includes(i) ? "-" : "") + v.toString(16).padStart(2, "0"),
  ).join("");
}

// Only convert the bounded display ratio after all monetary arithmetic is complete.
export function progress(amount: bigint, target: bigint) {
  if (amount <= 0n) return 0;
  if (amount >= target) return 100;
  return Number((amount * 100n) / target);
}
