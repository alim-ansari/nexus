import { parse } from "csv-parse/browser/esm/sync";
import {
  type Currency,
  type Posting,
} from "../../../../packages/schemas/finance";
import { blank, stableId, validated, type Line } from "./engine";
export const header =
  "date,type,account,destination,amount,currency,category,title,description,splits,reference";
function escapeCell(s: string) {
  const safe = /^\s*[=+@\-']/.test(s) ? "'" + s : s;
  return '"' + safe.replaceAll('"', '""') + '"';
}
export function exportCSV(lines: Line[]) {
  const account = (id: string) =>
    lines.find((l) => l.id === id)?.value.title ?? "";
  const data = lines.flatMap(({ value, id }) => {
    const d = value.detail;
    if (d.type !== "Transaction" || d.post.voided) return [];
    const p = d.post;
    return [
      [
        p.date,
        p.flow,
        account(p.from),
        p.to ? account(p.to) : "",
        p.amount,
        value.currency,
        p.category,
        value.title,
        value.body,
        p.splits.length ? JSON.stringify(p.splits) : "",
        id,
      ]
        .map(escapeCell)
        .join(","),
    ];
  });
  return [header, ...data].join("\r\n");
}
export async function previewCSV(
  text: string,
  lines: Line[],
  currency: Currency,
  owner: string,
) {
  if (text.length > 1000000) throw Error("Use a CSV under 1 MB.");
  const [columns, ...rows] = parse(text, {
    bom: true,
    record_delimiter: ["\r\n", "\n", "\r"],
    skip_empty_lines: true,
    max_record_size: 20000,
  }) as string[][];
  if (
    !columns ||
    columns.length !== 11 ||
    columns.some((c, i) => c !== header.split(",")[i]) ||
    !rows.length ||
    rows.length > 500
  )
    throw Error("Use the exact header and 1–500 transactions.");
  const account = (name: string) => {
    const matches = lines.filter(
      (l) =>
        l.value.detail.type === "Account" &&
        !l.value.detail.closed &&
        l.value.title === name,
    );
    if (matches.length !== 1)
      throw Error("Use an existing unique open account name.");
    return matches[0].id;
  };
  const ids = new Set(lines.map((l) => l.id));
  const prepared = [];
  for (const [i, row] of rows.entries()) {
    try {
      const [
        date,
        flow,
        from,
        to,
        amount,
        unit,
        category,
        title,
        body,
        splits,
        reference,
      ] = row.map((s) => s.replace(/^'(?=\s*[=+@\-'])/, ""));
      if (unit !== currency) throw Error("Choose the matching currency.");
      const v = blank("Transaction", currency);
      if (v.detail.type !== "Transaction") throw Error("Invalid transaction.");
      v.title = title;
      v.body = body;
      v.detail.post = {
        ...v.detail.post,
        date,
        flow: flow as Posting["flow"],
        from: account(from),
        to: to ? account(to) : null,
        amount,
        category,
        splits: splits ? JSON.parse(splits) : [],
      };
      const value = validated(v, lines);
      const accountId = v.detail.post.from;
      const source = lines.find((l) => l.id === accountId)?.value.detail;
      if (source?.type !== "Account") throw Error("Account missing.");
      const id = await stableId(
        owner,
        JSON.stringify([
          "csv",
          source.importKey,
          currency,
          reference.trim() || row,
        ]),
      );
      if (ids.has(reference) || ids.has(id))
        throw Error("Duplicate reference or transaction.");
      ids.add(id);
      prepared.push({ id, value });
    } catch (e) {
      throw Error("Row " + (i + 2) + " · " + (e as Error).message);
    }
  }
  return prepared;
}
