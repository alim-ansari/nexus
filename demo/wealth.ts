import type { Context } from "./workspace";
import type { Detail, Plan, Posting } from "../packages/schemas/finance";
import { validated, type Line } from "../apps/web/src/finance/engine";

export function wealth({ base, add, day }: Context) {
  const lines: Line[] = [];
  function save(title: string, detail: Detail, n = 0) {
    const value = validated(
      { ...base(title), currency: "INR", kind: "finance", detail },
      lines,
    );
    value.updated = base(title, "", "", n).updated;
    const id = add(value);
    lines.push({ id, value });
    return id;
  }
  const [bank, savings, cash] = (["Bank", "Savings", "Cash"] as const).map(
    (account, i) =>
      save(["Everyday account", "Rainy day fund", "Wallet"][i], {
        type: "Account",
        account,
        closed: false,
        opening: ["36500", "54000", "4600"][i],
        importKey: crypto.randomUUID(),
      }),
  );
  function post(
    title: string,
    amount: number,
    n: number,
    category: string,
    flow: Posting["flow"] = "Expense",
    from = bank,
    to: string | null = null,
    splits: Posting["splits"] = [],
  ) {
    save(
      title,
      {
        type: "Transaction",
        receipt: null,
        history: [],
        post: {
          amount: String(amount),
          flow,
          date: day(n),
          from,
          to,
          category,
          splits,
          planId: null,
          due: null,
          voided: false,
        },
      },
      n,
    );
  }
  for (const [i, name] of [
    "Food",
    "Transport",
    "Learning",
    "Home",
    "Leisure",
  ].entries()) {
    save(name + " budget", {
      type: "Budget",
      category: name,
      amount: ["6500", "3200", "4000", "22000", "3000"][i],
      period: "Monthly",
      start: day(-60).slice(0, 7) + "-01",
      closed: false,
      rollover: false,
    });
  }
  function plan(
    title: string,
    goal: Plan["goal"],
    amount: number,
    saved: number,
    n: number,
    category: string,
    repeat: Plan["repeat"] = "Once",
  ) {
    save(title, {
      type: "Plan",
      goal,
      category,
      amount: String(amount),
      saved: String(saved),
      scheduleKey: crypto.randomUUID(),
      date: day(n),
      repeat,
      closed: false,
    });
  }
  plan(
    "Three months of essentials",
    "Emergency fund",
    100000,
    64000,
    150,
    "Savings",
  );
  plan("Mysuru travel fund", "Savings goal", 18000, 13600, 12, "Travel");
  plan("Camera lens", "Wishlist", 14500, 5000, 45, "Leisure");
  plan(
    "Next studio salary",
    "Recurring income",
    72000,
    0,
    15,
    "Salary",
    "Monthly",
  );
  plan("Broadband", "Bill", 899, 0, 3, "Home", "Monthly");
  plan("Design library", "Subscription", 450, 0, 5, "Learning", "Monthly");
  plan("Bicycle", "Asset", 17000, 0, -40, "Transport");
  plan("Index fund", "Investment", 86500, 0, -30, "Savings");
  plan("Laptop instalments", "Money borrowed", 36000, 0, -32, "Equipment");
  for (const n of [-45, -15]) {
    post("Studio salary", 72000, n, "Salary", "Income");
    post("Apartment rent", 17500, n + 1, "Home");
    post(
      "Move to emergency fund",
      5000,
      n + 2,
      "Savings",
      "Transfer",
      bank,
      savings,
    );
    post("Arabic course", 1850, n + 4, "Learning");
  }
  for (let i = 0; i < 8; i++) {
    post("Sunday market", 810 + i * 34, -7 * i - 1, "Food");
    post("Metro recharge", 400, -7 * i - 2, "Transport");
    post("Lunch with the team", 220 + i * 10, -7 * i - 3, "Food");
  }
  post("Workshop illustration fee", 9500, -4, "Freelance", "Income");
  post("Rail tickets", 1640, -3, "Travel");
  post("Returned notebook", 190, -1, "Learning", "Refund");
  post("Coffee and breakfast", 175, 0, "Food", "Expense", cash);
  post("Market and stationery", 920, 0, "Food", "Expense", bank, null, [
    { category: "Food", amount: "680" },
    { category: "Learning", amount: "240" },
  ]);
}
