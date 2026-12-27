import { z } from "zod";
import { attachment } from "./collections.ts";
export const currencies = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "AUD",
  "CAD",
  "AED",
  "SAR",
] as const;
export const accountKinds = [
  "Cash",
  "Bank",
  "Digital wallet",
  "Credit card",
  "Savings",
  "Investment",
  "Custom",
] as const;
export const flows = [
  "Expense",
  "Income",
  "Transfer",
  "Refund",
  "Adjustment",
] as const;
export const periods = ["Daily", "Weekly", "Monthly", "Yearly"] as const;
export const goals = [
  "Savings goal",
  "Emergency fund",
  "Investment",
  "Asset",
  "Liability",
  "Money borrowed",
  "Money lent",
  "Wishlist",
  "Planned purchase",
  "Planned expense",
  "Subscription",
  "Bill",
  "Renewal",
  "Instalment",
  "Recurring income",
  "Recurring expense",
  "Recurring transfer",
] as const;
export type Currency = (typeof currencies)[number];
const pattern = /^-?\d{1,16}(?:\.\d{1,2})?$/;
export function minor(s: string) {
  if (!pattern.test(s))
    throw Error("Enter a decimal amount with at most two fractional digits.");
  const [a, b = ""] = s.replace("-", "").split(".");
  return BigInt(a + b.padEnd(2, "0")) * (s.startsWith("-") ? -1n : 1n);
}
export function decimal(n: bigint) {
  const value = (n < 0n ? -n : n).toString().padStart(3, "0");
  return (n < 0n ? "-" : "") + value.slice(0, -2) + "." + value.slice(-2);
}
const money = z
  .string()
  .regex(pattern, "Use at most 16 whole digits and two decimal places.");
const positive = money.refine(
  (s) => pattern.test(s) && minor(s) > 0n,
  "Enter a positive amount.",
);
const category = z.string().trim().max(80);
const date = z.iso
  .date()
  .refine(
    (s) => s >= "1900-01-01" && s <= "9998-12-31",
    "Choose a date from 1900 to 9998.",
  );
const id = z.uuid();
export const posting = z
  .strictObject({
    date,
    amount: money,
    flow: z.enum(flows),
    from: id,
    to: id.nullable(),
    category,
    splits: z
      .array(z.strictObject({ category: category.min(1), amount: positive }))
      .max(30),
    planId: id.nullable(),
    due: date.nullable(),
    voided: z.boolean(),
  })
  .superRefine((p, ctx) => {
    const error = (message: string) =>
      ctx.addIssue({ code: "custom", message });
    if (
      !pattern.test(p.amount) ||
      p.splits.some((x) => !pattern.test(x.amount))
    )
      return;
    if (
      minor(p.amount) === 0n ||
      (p.flow !== "Adjustment" && minor(p.amount) < 0n)
    )
      error("Only adjustments can be negative. Amount cannot be zero.");
    if (p.flow === "Transfer" ? !p.to || p.to === p.from : !!p.to)
      error("Choose two different accounts for transfers.");
    if (
      p.splits.length &&
      (!["Expense", "Refund"].includes(p.flow) ||
        p.splits.reduce((a, b) => a + minor(b.amount), 0n) !== minor(p.amount))
    )
      error("Split amounts must add up to the expense or refund.");
    if (p.due && !p.planId) error("Missing linked plan.");
  });
const revision = z.strictObject({
  post: posting,
  title: z.string().max(160),
  body: z.string().max(2000),
  updated: z.int().positive(),
});
export const financeFields = {
  currency: z.enum(currencies),
  detail: z.discriminatedUnion("type", [
    z.strictObject({
      type: z.literal("Account"),
      account: z.enum(accountKinds),
      importKey: id,
      opening: money,
      closed: z.boolean(),
    }),
    z.strictObject({
      type: z.literal("Transaction"),
      post: posting,
      history: z.array(revision),
      receipt: attachment.nullable(),
    }),
    z.strictObject({
      type: z.literal("Budget"),
      amount: positive,
      category,
      period: z.enum(periods),
      start: date,
      rollover: z.boolean(),
      closed: z.boolean(),
    }),
    z.strictObject({
      type: z.literal("Plan"),
      goal: z.enum(goals),
      scheduleKey: id,
      amount: positive,
      saved: money.refine(
        (s) => pattern.test(s) && minor(s) >= 0n,
        "Progress cannot be negative.",
      ),
      date,
      repeat: z.enum(["Once", ...periods]),
      category,
      closed: z.boolean(),
    }),
  ]),
};
export type Posting = z.infer<typeof posting>;
export type Detail = z.infer<typeof financeFields.detail>;
export type Plan = Extract<Detail, { type: "Plan" }>;
export type Budget = Extract<Detail, { type: "Budget" }>;
export function remapFinance(d: Detail, map: (id: string) => string): Detail {
  if (d.type !== "Transaction") return d;
  const convert = (p: Posting) => ({
    ...p,
    from: map(p.from),
    to: p.to ? map(p.to) : null,
    planId: p.planId ? map(p.planId) : null,
  });
  return {
    ...d,
    post: convert(d.post),
    history: d.history.map((h) => ({ ...h, post: convert(h.post) })),
  };
}
