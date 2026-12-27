import { sealNavigation, readNavigation } from "../../../packages/crypto";
import Dexie, { type Table } from "dexie";
import { io } from "socket.io-client";
import { backupWorkspace, encrypt, decrypt } from "../../../packages/crypto";
import {
  copyGraph,
  type LinkedItem,
  page,
  type Vault,
  type Operation,
  type Item,
} from "../../../packages/schemas";
import { request, RequestError, conflict } from "../../../packages/sync";

export type Entry = {
  local: Operation;
  value: Item | null;
  remote?: Operation;
  other?: Item | null;
};
export type PendingChange = { id: string; value: Item | null; before?: Entry };
export type Snapshot = { items: Entry[]; pending: number };
class Database extends Dexie {
  local!: Table<Operation, string>;
  remote!: Table<Operation, string>;
  pending!: Table<Operation, string>;
  meta!: Table<number, string>;
  constructor(owner: string) {
    super("nexus-" + owner);
    this.version(1).stores({
      local: "id",
      remote: "id",
      pending: "operation,id,revision",
      meta: "",
    });
  }
}
export class Store {
  async navigation() {
    const data = localStorage.getItem("navigation-" + this.owner);
    return data ? readNavigation(this.key, this.owner, data) : null;
  }
  async configure(value: unknown) {
    localStorage.setItem(
      "navigation-" + this.owner,
      JSON.stringify(await sealNavigation(this.key, this.owner, value)),
    );
  }
  db: Database;
  device: string;
  constructor(
    readonly owner: string,
    private key: CryptoKey,
  ) {
    this.db = new Database(owner);
    this.device = localStorage.device ??= crypto.randomUUID();
  }
  // Reuse only an exact, already authenticated envelope within this unlocked session.
  private verified = new Map<string, { encoded: string; value: Item | null }>();
  private async decode(o: Operation) {
    const encoded = JSON.stringify(o);
    const cached = this.verified.get(o.id);
    if (cached?.encoded === encoded) return cached.value;
    const value = await decrypt(this.key, this.owner, o);
    this.verified.set(o.id, { encoded, value });
    return value;
  }
  async read(): Promise<Snapshot> {
    const { local, remote, pending } = await this.db.transaction(
      "r",
      this.db.tables,
      async () => ({
        local: await this.db.local.toArray(),
        remote: new Map((await this.db.remote.toArray()).map((o) => [o.id, o])),
        pending: await this.db.pending.toArray(),
      }),
    );
    const items = await Promise.all(
      local.map(async (o) => {
        const head = remote.get(o.id);
        const value = await this.decode(o);
        if (head && conflict(head, pending))
          return {
            local: o,
            value,
            remote: head,
            other: await decrypt(this.key, this.owner, head),
          };
        return { local: o, value };
      }),
    );
    return {
      items: items
        .filter((i) => i.value || "remote" in i)
        .sort((a, b) => (b.value?.updated ?? 0) - (a.value?.updated ?? 0)),
      pending: pending.length,
    };
  }

  async clearSynced() {
    const db = this.db;
    await db.transaction("rw", db.tables, async () => {
      if (await db.pending.count())
        throw Error("Pending changes must sync first.");
      for (const table of db.tables) await table.clear();
    });
    this.verified.clear();
    await request("logout", {});
  }
  async exportItems(v: Vault) {
    const { items } = await this.read();
    if (items.some((i) => i.remote))
      throw Error("Resolve conflicts before exporting.");
    return backupWorkspace(
      this.key,
      v,
      items.flatMap((i) =>
        i.value ? [{ id: i.local.id, value: i.value }] : [],
      ),
    );
  }
  async importItems(items: LinkedItem[]) {
    return this.insertNew(copyGraph(items));
  }
  async insertNew(items: LinkedItem[]) {
    const records: Operation[] = [];
    for (const { id, value: item } of items)
      records.push(
        await encrypt(this.key, this.owner, id, this.device, 1, item),
      );
    await this.db.transaction("rw", this.db.tables, async () => {
      await this.db.local.bulkAdd(records);
      await this.db.pending.bulkAdd(records);
    });
  }
  async apply(changes: PendingChange[], log: LinkedItem) {
    const list: PendingChange[] = [...changes, log];
    if (
      !changes.length ||
      changes.length > 50 ||
      new Set(list.map((x) => x.id)).size !== list.length
    )
      throw Error("Select 1–50 distinct records.");
    const records = await Promise.all(
      list.map(({ id, value, before }) =>
        encrypt(
          this.key,
          this.owner,
          id,
          this.device,
          (before?.local.revision ?? 0) + 1,
          value,
        ),
      ),
    );
    const db = this.db;
    await db.transaction("rw", db.tables, async () => {
      for (const { id, before } of list) {
        const current = await db.local.get(id);
        const remote = await db.remote.get(id);
        if (
          current?.operation !== before?.local.operation ||
          before?.remote ||
          (remote &&
            conflict(remote, await db.pending.where("id").equals(id).toArray()))
        )
          throw Error(
            "A record changed or this action already ran. Review the latest records.",
          );
      }
      await db.local.bulkPut(records);
      await db.pending.bulkAdd(records);
    });
    return records
      .slice(0, -1)
      .map((local, i) => ({ local, value: changes[i].value }));
  }
  async save(
    value: Item | null,
    entry?: Entry,
    resolution?: "local" | "remote" | "both",
  ) {
    const { db } = this;
    if (value?.automated && !resolution) value = { ...value, automated: false };
    const id = entry?.local.id ?? crypto.randomUUID();
    const base = entry?.remote ?? entry?.local;
    const next = await encrypt(
      this.key,
      this.owner,
      id,
      this.device,
      (base?.revision ?? 0) + 1,
      value,
    );
    const copy =
      resolution === "both"
        ? await encrypt(
            this.key,
            this.owner,
            crypto.randomUUID(),
            this.device,
            1,
            value,
          )
        : null;
    await db.transaction("rw", db.tables, async () => {
      const current = await db.local.get(id),
        remote = await db.remote.get(id);
      if (
        current?.operation !== entry?.local.operation ||
        (entry?.remote && remote?.operation !== entry.remote.operation)
      )
        throw Error("This item changed. Copy any draft and reopen it.");
      if (entry?.remote) {
        if (!resolution) throw Error("Resolve both versions first.");
        await db.pending.where("id").equals(id).delete();
        if (resolution !== "local") {
          await db.local.put(entry.remote);
          if (copy) {
            await db.local.add(copy);
            await db.pending.add(copy);
          }
          return;
        }
      }
      await db.local.put(next);
      await db.pending.add(next);
    });
    return copy ?? (resolution === "remote" ? entry!.remote! : next);
  }
  private async pull() {
    const { db, owner } = this;
    while (true) {
      const after = (await db.meta.get("cursor")) ?? 0;
      const rows = page.parse(await request(owner + "/changes?after=" + after));
      for (const { cursor, ...data } of rows) {
        await decrypt(this.key, owner, data);
        await db.transaction("rw", db.tables, async () => {
          const previous = await db.remote.get(data.id);
          if (
            cursor !== ((await db.meta.get("cursor")) ?? 0) + 1 ||
            data.revision !== (previous?.revision ?? 0) + 1
          )
            throw Error("Invalid history");
          await db.remote.put(data);
          const queued = await db.pending.get(data.operation);
          if (
            queued &&
            queued.id === data.id &&
            queued.revision === data.revision
          )
            await db.pending.delete(data.operation);
          if (!(await db.pending.where("id").equals(data.id).count()))
            await db.local.put(data);
          await db.meta.put(cursor, "cursor");
        });
      }
      if (rows.length < 25) return;
    }
  }
  async sync() {
    return navigator.locks.request("sync-" + this.owner, async () => {
      await this.pull();
      const blocked = new Set<string>();
      for (const pending of await this.db.pending
        .orderBy("revision")
        .toArray()) {
        if (blocked.has(pending.id)) continue;
        const remote = await this.db.remote.get(pending.id);
        if (conflict(remote, [pending])) {
          blocked.add(pending.id);
          continue;
        }
        try {
          await request(this.owner + "/changes", pending);
        } catch (e) {
          if (!(e instanceof RequestError && e.status === 409)) throw e;
          blocked.add(pending.id);
        }
      }
      await this.pull();
    });
  }
  watch(set: (status: string) => void, refresh: () => void) {
    const socket = io({ transports: ["websocket"], forceNew: true });
    let stopped = false,
      running = false,
      again = false,
      retry = 1000,
      timer: number;
    const run = async () => {
      if (stopped) return;
      if (running) {
        again = true;
        return;
      }
      running = true;
      clearTimeout(timer);
      set(navigator.onLine ? "Syncing" : "Offline");
      let delay = 30000;
      try {
        if (navigator.onLine) {
          await this.sync();
          if (!stopped) set("Synced");
        }
        retry = 1000;
      } catch (e) {
        if (!stopped)
          set(
            !navigator.onLine
              ? "Offline"
              : e instanceof RequestError && [401, 403].includes(e.status)
                ? "Sign in to sync"
                : "Sync failed",
          );
        delay = retry;
        retry = Math.min(retry * 2, 60000);
      } finally {
        running = false;
        if (!stopped) {
          refresh();
          timer = window.setTimeout(run, again ? 100 : delay);
          again = false;
        }
      }
    };
    socket.on("changed", run).on("connect", run);
    window.addEventListener("online", run);
    window.addEventListener("offline", run);
    run();
    return {
      run,
      stop: () => {
        stopped = true;
        this.verified.clear();
        socket.disconnect();
        clearTimeout(timer);
        window.removeEventListener("online", run);
        window.removeEventListener("offline", run);
      },
    };
  }
}
