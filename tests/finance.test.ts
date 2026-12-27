import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { copyGraph, item } from "../packages/schemas";
import { navigation, sections } from "../packages/schemas/collections";
import {
  minor,
  decimal,
  posting,
  type Posting,
  type Budget,
} from "../packages/schemas/finance";
import {
  balance,
  blank,
  posted,
  validated,
  totals,
  worth,
  cycle,
  budgetStatus,
  nextDue,
  stableId,
  type Line,
} from "../apps/web/src/finance/engine";
import { exportCSV, previewCSV, header } from "../apps/web/src/finance/csv";
const a = randomUUID(),
  b = randomUUID(),
  owner = randomUUID();
const accounts: Line[] = [
  { id: a, value: { ...blank("Account", "INR"), title: "Bank" } },
  { id: b, value: { ...blank("Account", "INR"), title: "Cash" } },
];
const tx = (args: Partial<Posting> = {}): Posting => ({
  date: "2026-12-15",
  flow: "Expense",
  amount: "0.10",
  from: a,
  to: null,
  category: "Food",
  splits: [],
  planId: null,
  due: null,
  voided: false,
  ...args,
});
function line(p: Posting): Line {
  const value = blank("Transaction", "INR");
  value.title = "Lunch";
  value.detail = { type: "Transaction", post: p, history: [], receipt: null };
  return { value, id: randomUUID() };
}
it("keeps transfers balanced above the safe integer range and excludes them from reports", () => {
  const p = tx({ flow: "Transfer", to: b, amount: "9007199254740993.01" });
  const posts = posted([
    ...accounts,
    line(p),
    line(tx()),
    line(tx({ amount: "0.20" })),
  ]);
  expect(decimal(balance(b, "0", posts))).toBe("9007199254740993.01");
  expect(balance(a, "0", posts) + balance(b, "0", posts)).toBe(-30n);
  expect(totals(posts)).toMatchObject({ expense: 30n, income: 0n, net: -30n });
  expect(posted([accounts[0], line(p)])).toHaveLength(0);
  expect(() =>
    validated(line(p).value, [
      accounts[0],
      { id: b, value: { ...accounts[1].value, currency: "USD" } },
    ]),
  ).toThrow();
  for (const amount of ["1.000", "1e1", "-2", "0", "Infinity", ""])
    expect(posting.safeParse({ ...p, amount }).success).toBe(false);
  expect(posting.safeParse({ ...p, to: a }).success).toBe(false);
  expect(minor("-0.01")).toBe(-1n);
});
it("allocates split spending, credits refunds, validates sums and carries balances across anchored periods", () => {
  const p = tx({
    amount: "10",
    splits: [
      { category: "Food", amount: "3.20" },
      { category: "Travel", amount: "6.80" },
    ],
  });
  expect(posting.safeParse({ ...p, amount: "9.99" }).success).toBe(false);
  const data = [
    posting.parse(p),
    tx({ flow: "Refund", amount: "0.20" }),
    tx({ amount: "4", date: "2026-11-30" }),
    tx({ amount: "9", date: "2027-01-01" }),
  ];
  const budget: Budget = {
    type: "Budget",
    start: "2026-11-01",
    period: "Monthly",
    amount: "10",
    category: "Food",
    rollover: true,
    closed: false,
  };
  expect(budgetStatus(budget, data, "2026-12-31")).toMatchObject({
    used: 300n,
    carry: 600n,
    left: 1300n,
  });
  expect(
    budgetStatus({ ...budget, rollover: false }, data, "2026-12-31").left,
  ).toBe(700n);
  expect(cycle("2024-01-31", "Monthly", 1)).toBe("2024-02-29");
  expect(cycle("2024-01-31", "Monthly", 2)).toBe("2024-03-31");
  expect(cycle("2024-02-29", "Yearly", 1)).toBe("2025-02-28");
});
it("keeps corrections and remaps every historical account and schedule reference on restore", () => {
  const id = randomUUID(),
    date = "2024-01-31";
  const plan = blank("Plan", "INR");
  plan.title = "Rent";
  if (plan.detail.type !== "Plan") throw Error();
  const d = (plan.detail = {
    ...plan.detail,
    amount: "40",
    goal: "Subscription",
    repeat: "Monthly",
    date,
  });
  const old = line(tx({ planId: id, due: date, date }));
  const change = line(
    tx({ from: b, amount: "11", planId: id, due: date, date }),
  );
  const edited = validated(change.value, accounts, old.value, old.id);
  const [first, second, schedule, record] = copyGraph([
    ...accounts,
    { id, value: plan },
    { id: old.id, value: edited },
  ]);
  expect(record.value).toMatchObject({
    detail: {
      post: { from: second.id, planId: schedule.id },
      history: [{ post: { from: first.id, planId: schedule.id } }],
    },
  });
  const posts = posted([...accounts, { ...old, value: edited }]);
  expect(nextDue(id, d, posts)).toBe("2024-02-29");
  expect(worth(accounts, posts)).toBe(-1100n);
  expect(posted([...accounts, line(tx({ voided: true }))])).toEqual([]);
  expect(item.safeParse(record.value).success).toBe(true);
});
it("validates entire CSV batches and neutralises spreadsheet formulas on export", async () => {
  const row = line(tx());
  row.value.title = "=SUM(A1)";
  row.value.body = 'comma, quote " and\nnewline';
  const csv = exportCSV([...accounts, row]);
  expect(csv).toContain("'=SUM");
  const [first] = await previewCSV(csv, accounts, "INR", owner);
  expect(first.value).toMatchObject({
    title: row.value.title,
    body: row.value.body,
  });
  await expect(
    previewCSV(csv, [...accounts, first], "INR", owner),
  ).rejects.toThrow("Duplicate");
  await expect(
    previewCSV(
      csv + "\n2026-02-30,Expense,Bank,,4,INR,Food,Lunch,,,2",
      accounts,
      "INR",
      owner,
    ),
  ).rejects.toThrow("Row 3");
  await expect(
    previewCSV(
      header + "\n2026-01-01,Transfer,Bank,Cash,2,USD,,Move,,,2",
      accounts,
      "INR",
      owner,
    ),
  ).rejects.toThrow("currency");
  expect(await stableId(owner, "due:" + a)).toBe(
    await stableId(owner, "due:" + a),
  );
  expect(await stableId(owner, "due:" + a)).not.toBe(
    await stableId(owner, "due:" + b),
  );
});
it("adds Wealth to existing encrypted navigation preferences", () => {
  const prefs = navigation.parse({
    order: sections.filter((s) => s !== "finance"),
    landing: "task",
    mobile: ["home", "inbox", "task", "note"],
    hidden: ["planner"],
    names: { task: "Today" },
  });
  expect(prefs.order).toContain("finance");
  expect(prefs.currency).toBe("INR");
  expect(prefs.names.task).toBe("Today");
});
it("tracks loan repayments and investments without counting savings goals twice", () => {
  const loan = blank("Plan", "INR"),
    asset = blank("Plan", "INR");
  if (loan.detail.type !== "Plan" || asset.detail.type !== "Plan")
    throw Error();
  loan.title = "Loan";
  loan.detail = {
    ...loan.detail,
    goal: "Money borrowed",
    amount: "100",
    saved: "5",
  };
  asset.detail = { ...asset.detail, goal: "Investment", amount: "150" };
  const id = randomUUID();
  const lines = [
    ...accounts,
    { id, value: loan },
    { id: randomUUID(), value: asset },
  ];
  const repayment = line(tx({ amount: "20", planId: id }));
  const payment = validated(repayment.value, lines);
  const paid = [...lines, { ...repayment, value: payment }];
  expect(worth(lines, [])).toBe(5500n);
  expect(worth(paid, posted(paid))).toBe(5500n);
  expect(() =>
    validated(line(tx({ amount: "80", planId: id })).value, paid),
  ).toThrow("outstanding");
  asset.detail.goal = "Savings goal";
  expect(worth(paid, posted(paid))).toBe(-9500n);
});
