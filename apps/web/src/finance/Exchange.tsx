import { useState } from "react";
import type { Vault, LinkedItem } from "../../../../packages/schemas";
import { unlock } from "../../../../packages/crypto";
import type { Currency } from "../../../../packages/schemas/finance";
import { exportCSV, previewCSV, header } from "./csv";
import type { Line } from "./engine";
export function Exchange({
  lines,
  owner,
  vault,
  currency,
  insert,
}: {
  lines: Line[];
  owner: string;
  vault: Vault;
  currency: Currency;
  insert: (rows: LinkedItem[]) => void;
}) {
  const version = lines
    .filter((l) => l.value.detail.type === "Account")
    .map((l) => l.entry?.local.operation)
    .sort()
    .join(",");
  const [reviewed, record] = useState("");
  const [password, set] = useState("");
  const [error, report] = useState("");
  const [preview, show] = useState<Awaited<ReturnType<typeof previewCSV>>>([]);
  const [loading, busy] = useState(false);
  async function read(file: File) {
    show([]);
    report("");
    busy(true);
    try {
      if (file.size > 1000000) throw Error("Choose a CSV under 1 MB.");
      record(version);
      show(await previewCSV(await file.text(), lines, currency, owner));
    } catch (err) {
      report((err as Error).message);
    } finally {
      busy(false);
    }
  }
  async function download() {
    busy(true);
    try {
      await unlock(vault, password);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([exportCSV(lines)], { type: "text/csv;charset=utf-8" }),
      );
      a.download = "transactions-" + currency + ".csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      report("");
    } catch {
      report("Check your vault passphrase.");
    } finally {
      set("");
      busy(false);
    }
  }
  return (
    <fieldset className="box" disabled={loading}>
      <h3>Import transactions</h3>
      <p>
        Use this header with dates in YYYY-MM-DD, open account names, decimal
        amounts and unique references. Leave unused columns empty. Splits use a
        JSON array of category and amount strings.
      </p>
      <code>{header}</code>
      <label>
        CSV file
        <input
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) read(f);
            e.target.value = "";
          }}
        />
      </label>
      {preview.length > 0 && (
        <>
          <h3>Review {preview.length} transactions</h3>
          {preview.map(({ id, value }) => {
            const d = value.detail;
            if (d.type !== "Transaction") return null;
            const p = d.post;
            return (
              <p key={id}>
                {p.date} · {value.title} · {p.flow} ·{" "}
                {lines.find((l) => l.id === p.from)?.value.title}{" "}
                {p.to && "→ " + lines.find((l) => l.id === p.to)?.value.title} ·{" "}
                {currency} {p.amount} ·{" "}
                {p.splits.length
                  ? p.splits
                      .map((part) => part.category + " " + part.amount)
                      .join(" / ")
                  : p.category}
              </p>
            );
          })}
          <button
            className="primary"
            onClick={() => {
              if (
                reviewed !== version ||
                preview.some((row) => lines.some((l) => l.id === row.id))
              ) {
                report(
                  "Accounts or transactions changed. Review the file again.",
                );
                show([]);
                return;
              }
              if (confirm("Import all reviewed transactions?")) {
                insert(preview);
                show([]);
              }
            }}
          >
            Confirm import
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <h3>Export transactions</h3>
      <p>
        This creates an unencrypted CSV of all non-void transactions in{" "}
        {currency}. For history, plan links and receipts use an encrypted
        backup.
      </p>
      <label>
        Vault passphrase
        <input
          type="password"
          autoComplete="off"
          value={password}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      <button className="secondary" onClick={download}>
        Download plaintext CSV
      </button>
    </fieldset>
  );
}
