import { item, type Item, type LinkedItem } from "../../../packages/schemas";
import { minor } from "../../../packages/schemas/finance";
import type { Version } from "../../../packages/schemas/desktop";
export const fresh = (records: LinkedItem[]) =>
  records.map(({ id, value }) => revise(id, value));
export function revise(
  id: string,
  value: Item | null,
  ...parents: Version[]
): Version {
  return {
    id,
    tip: crypto.randomUUID(),
    value: value && item.parse(value),
    past: [...new Set(parents.flatMap((p) => [...p.past, p.tip]))],
  };
}
export type Decision = "local" | "incoming" | "both" | "edit";
export type Conflict = {
  local?: Version;
  incoming: Version;
  reason: string;
  duplicate?: Version;
  choice?: Decision;
  body?: string;
};
function transaction(v: Item | null) {
  if (
    v?.kind !== "finance" ||
    v.detail.type !== "Transaction" ||
    v.detail.post.voided
  )
    return;
  const p = v.detail.post;
  return [
    v.currency,
    p.flow,
    minor(p.amount),
    p.date,
    v.title.trim().toLowerCase(),
  ].join("|");
}
export function subset(rows: Version[], selected: Set<string>) {
  const wanted = new Set(selected),
    byId = new Map(rows.map((r) => [r.id, r]));
  // Follow references (including nested historical postings) to avoid broken links.
  function visit(v: unknown) {
    if (typeof v === "string" && byId.has(v)) wanted.add(v);
    else if (v && typeof v === "object") Object.values(v).forEach(visit);
  }
  for (const key of wanted) visit(byId.get(key)?.value);
  return rows.filter((r) => wanted.has(r.id));
}
export function preview(current: Version[], incoming: Version[]) {
  const map = new Map(current.map((r) => [r.id, r]));
  const payments = new Map(
    current.flatMap((r) => {
      const k = transaction(r.value);
      return k ? [[k, r] as const] : [];
    }),
  );
  const changes: Version[] = [],
    conflicts: Conflict[] = [];
  let skipped = 0,
    added = 0,
    updated = 0;
  for (const row of incoming) {
    const local = map.get(row.id);
    if (!local) {
      const duplicate = payments.get(transaction(row.value) ?? "");
      if (duplicate)
        conflicts.push({
          incoming: row,
          duplicate,
          reason: "Possible duplicate transaction",
        });
      else {
        changes.push(row);
        added++;
      }
    } else if (local.tip === row.tip || local.past.includes(row.tip)) {
      skipped++;
    } else if (JSON.stringify(local.value) === JSON.stringify(row.value)) {
      changes.push({
        ...local,
        past: [...new Set([...local.past, ...row.past, row.tip])].filter(
          (x) => x !== local.tip,
        ),
      });
      skipped++;
    } else if (!row.value || !local.value) {
      conflicts.push({
        local,
        incoming: row,
        reason: row.value ? "Deleted locally" : "Deleted in backup",
      });
    } else if (row.past.includes(local.tip)) {
      changes.push(row);
      updated++;
    } else
      conflicts.push({ local, incoming: row, reason: "Both versions changed" });
  }
  return { changes, conflicts, added, updated, skipped };
}
export function resolve(current: Version[], plan: ReturnType<typeof preview>) {
  const map = new Map(current.map((r) => [r.id, r]));
  for (const row of plan.changes) map.set(row.id, row);
  for (const { choice, body, local, incoming, duplicate } of plan.conflicts) {
    if (!choice) throw Error("Choose how to handle every conflict.");
    if (duplicate) {
      map.set(
        incoming.id,
        choice === "incoming" ? incoming : revise(incoming.id, null, incoming),
      );
      continue;
    }
    if (!local) throw Error("Missing local record");
    let value = choice === "incoming" ? incoming.value : local.value;
    if (choice === "both") {
      if (!local.value || !incoming.value || !canCopy(incoming.value))
        throw Error("Cannot duplicate this type.");
      const id = crypto.randomUUID();
      map.set(
        id,
        revise(id, {
          ...incoming.value,
          title: incoming.value.title.slice(0, 148) + " (backup)",
        }),
      );
    }
    if (choice === "edit" && value && canEdit(value))
      value = { ...value, body: body ?? value.body, updated: Date.now() };
    map.set(local.id, revise(local.id, value, local, incoming));
  }
  return [...map.values()];
}
export const canEdit = (v: Item) =>
  ["note", "article", "principle", "idea", "inbox", "task"].includes(v.kind);
export const canCopy = (v: Item) =>
  canEdit(v) || ["event", "book", "row", "flashcard"].includes(v.kind);
