import { useState } from "react";
import { subMonths, parseISO } from "date-fns";
import {
  decimal,
  type Currency,
  type Posting,
} from "../../../../packages/schemas/finance";
import { day, totals, label, today, progress } from "./engine";
export function Reports({
  posts,
  currency,
}: {
  posts: Posting[];
  currency: Currency;
}) {
  const [month, set] = useState(today().slice(0, 7));
  const months = Array.from({ length: 12 }, (_, i) =>
    day(subMonths(parseISO(month + "-01"), i)).slice(0, 7),
  );
  const report = (m: string) =>
    totals(posts.filter((p) => p.date.startsWith(m)));
  const t = report(month);
  const trends = months.map((m) => ({ m, r: report(m) }));
  const max = trends.reduce(
    (a, { r }) => [a, r.income, r.expense].reduce((x, y) => (x > y ? x : y)),
    0n,
  );

  return (
    <>
      <div className="db-line">
        <label>
          Report month
          <input
            type="month"
            value={month}
            min="1900-01"
            max="9998-12"
            onChange={(e) => {
              if (/^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value))
                set(e.target.value);
            }}
          />
        </label>
      </div>
      <div className="db-grid">
        {Object.entries({
          Income: t.income,
          Expenses: t.expense,
          "Cash flow": t.net,
          Adjustments: t.adjustments,
        }).map(([name, n]) => (
          <div key={name} className="db-card">
            <small>{name}</small>
            <strong>{label(n, currency)}</strong>
          </div>
        ))}
      </div>
      <p>
        Savings rate ·{" "}
        {t.income > 0n
          ? decimal((t.net * 10000n) / t.income) + "%"
          : "No income"}
      </p>
      <p className="help">
        Expenses include refunds as credits. Transfers and adjustments are
        excluded from cash flow and savings rate.
      </p>
      <h3>Spending by category</h3>
      {!t.categories.size && (
        <p className="help">No expenses or refunds this month.</p>
      )}
      {[...t.categories].map(([k, n]) => (
        <div className="db-card" key={k}>
          {k} · {label(n, currency)}{" "}
          {t.expense > 0n && " · " + decimal((n * 10000n) / t.expense) + "%"}
        </div>
      ))}
      <h3>Monthly comparison · {currency}</h3>
      <div className="db-scroll">
        <table>
          <thead>
            <tr>
              <th>Month</th>
              <th>Income</th>
              <th>Expenses</th>
              <th>Cash flow</th>
            </tr>
          </thead>
          <tbody>
            {trends.map(({ m, r }) => {
              return (
                <tr key={m}>
                  <td>{m}</td>
                  <td>
                    {decimal(r.income)}
                    <progress
                      aria-label={m + " income"}
                      max={100}
                      value={progress(r.income, max)}
                    />
                  </td>
                  <td>
                    {decimal(r.expense)}
                    <progress
                      className="spending"
                      aria-label={m + " expenses"}
                      max={100}
                      value={progress(r.expense, max)}
                    />
                  </td>
                  <td>{decimal(r.net)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
