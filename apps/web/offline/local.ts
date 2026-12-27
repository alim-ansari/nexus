import { installedWeb, browserCommand } from "./browser";
import { android, mobile } from "./android";
import {
  rewrap,
  createVault,
  unlock,
  encrypt,
  sealNavigation,
  readNavigation,
  archiveDesktop,
  openDesktop,
} from "../../../packages/crypto";
import {
  vault,
  type Vault,
  type Item,
  type LinkedItem,
} from "../../../packages/schemas";
import { navigation } from "../../../packages/schemas/collections";
import {
  Store,
  type Snapshot,
  type Entry,
  type PendingChange,
} from "../src/store";
import {
  dataSchema,
  identity,
  type Data,
  type Version,
} from "../../../packages/schemas/desktop";
import { revise, fresh } from "./history";

export async function invoke<T>(
  name: string,
  args: Record<string, unknown> = {},
): Promise<T> {
  try {
    if (android) return await mobile<T>(name, args);
    if (installedWeb) return browserCommand(name, args) as Promise<T>;
    const ipc = (
      window as Window & {
        __TAURI__?: {
          core: {
            invoke: (cmd: string, args: Record<string, unknown>) => Promise<T>;
          };
        };
      }
    ).__TAURI__;
    if (!ipc) throw Error("Open NEXUS using the desktop application.");
    return await ipc.core.invoke(name, args);
  } catch (e) {
    throw e instanceof Error ? e : Error(String(e));
  }
}
export function profileId(name: string) {
  const result = identity.safeParse(name);
  if (!result.success)
    throw Error("Enter a profile name without control characters.");
  return result.data;
}
export async function inspectFile(
  file: File,
  name: string,
  password: string,
  recovery: boolean,
) {
  if (file.size > 90000000)
    throw Error("File exceeds the desktop backup limit.");
  const text = await file.text();
  try {
    const v = vault.parse(JSON.parse(text).vault);
    const k = await unlock(v, password, recovery);
    const data = dataSchema.parse(await openDesktop(k, v, text));
    if (data.name.toLowerCase() !== profileId(name).toLowerCase())
      throw Error();
    return { v, k, data };
  } catch {
    throw Error(
      "Cannot open this file. Check the original name, credential and file integrity.",
    );
  }
}
export async function exportBlob(blob: Blob, name: string) {
  if (installedWeb) {
    const link = document.createElement("a");
    link.download = name;
    link.href = URL.createObjectURL(blob);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    return true;
  }
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let b = "";
  for (let i = 0; i < bytes.length; i += 8192)
    b += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return invoke<boolean>("export_file", { name, data: btoa(b) });
}
export function installDownloads() {
  if (installedWeb) return;
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download && this.href.startsWith("blob:")) {
      const name = this.download;
      void fetch(this.href)
        .then((r) => r.blob())
        .then((b) => exportBlob(b, name))
        .catch(() => alert("Could not save this file."));
    } else click.call(this);
  };
}
function displayKey(owner: string, k: string) {
  return k === "layout" ? "layout-" + owner : k;
}
const prefKeys = [
  "theme",
  "density",
  "size",
  "accent",
  "lockMinutes",
  "layout",
  "interval",
] as const;
function preferences(owner: string) {
  return Object.fromEntries(
    prefKeys.flatMap((k) => {
      const value = localStorage.getItem(displayKey(owner, k));
      return value === null ? [] : [[k, value]];
    }),
  );
}
function restorePrefs(owner: string, prefs: Data["preferences"]) {
  for (const k of prefKeys) {
    const key = displayKey(owner, k);
    if (prefs[k] !== undefined) localStorage.setItem(key, prefs[k]!);
    else localStorage.removeItem(key);
  }
}
export async function initialize(data: Data, v: Vault, k: CryptoKey) {
  const key = Array.from(crypto.getRandomValues(new Uint8Array(32)), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
  const header = JSON.stringify({
    v,
    access: await sealNavigation(k, v.id, { key }),
  });
  const archive = await archiveDesktop(k, v, dataSchema.parse(data));
  await invoke("create_profile", { key, header, archive });
  restorePrefs(v.id, data.preferences);
  return new LocalStore(v, k, key, 1, data);
}
export async function create(name: string, pass: string, demo = false) {
  const { vault: v, key: k, secret } = await createVault(pass);
  const data: Data = {
    name: profileId(name),
    preferences: {},
    layout: null,
    rows: [],
  };
  if (demo) {
    const { workspace } = await import("../../../demo/workspace");
    data.rows = fresh(workspace());
    return { store: new LocalStore(v, k, "", 1, data), secret };
  }
  return { store: await initialize(data, v, k), secret };
}
export async function enter(
  header: string,
  pass: string,
  recovery: boolean,
  biometric = false,
) {
  const raw = JSON.parse(header),
    v = vault.parse(raw.v);
  const device = biometric
    ? JSON.parse(await invoke<string>("bio_open"))
    : null;
  const { key, k } = await (async () => {
    try {
      const k = device
        ? await unlock(device.v, device.secret)
        : await unlock(v, pass, recovery);
      const access = (await readNavigation(
        k,
        v.id,
        JSON.stringify(raw.access),
      )) as { key: string };
      return { key: access.key, k };
    } catch {
      throw Error("Check the password or recovery key.");
    }
  })();
  const [generation, text] = await invoke<[number, string]>("load_profile", {
    key,
  });
  const data = dataSchema.parse(await openDesktop(k, v, text));

  return new LocalStore(v, k, key, generation, data);
}

export class LocalStore extends Store {
  private cache = new Map<string, Entry>();
  private busy = false;
  get demo() {
    return !this.dbKey;
  }
  constructor(
    readonly v: Vault,
    private k: CryptoKey,
    private dbKey: string,
    public generation: number,
    public data: Data,
  ) {
    super(v.id, k);
  }
  override async navigation() {
    return this.data.layout;
  }
  override async configure(value: unknown) {
    await this.commit({ ...this.data, layout: navigation.parse(value) });
  }
  override watch(set: (s: string) => void) {
    const run = async () => {
      set(this.demo ? "Demo" : "On this device");
    };
    void run();
    return { run, stop: () => this.cache.clear() };
  }
  private async entry(row: Version): Promise<Entry> {
    let cached = this.cache.get(row.tip);
    if (!cached) {
      const local = await encrypt(
        this.k,
        this.owner,
        row.id,
        this.device,
        row.past.length + 1,
        row.value,
      );
      cached = { local, value: row.value };
      this.cache.set(row.tip, cached);
    }
    return cached;
  }
  override async read(): Promise<Snapshot> {
    const items = await Promise.all(
      this.data.rows.filter((r) => r.value).map((r) => this.entry(r)),
    );
    return {
      pending: 0,
      items: items.sort((a, b) => b.value!.updated - a.value!.updated),
    };
  }
  currentPreferences() {
    return preferences(this.owner);
  }
  archive(data: Data = this.data) {
    return archiveDesktop(this.k, this.v, {
      ...data,
      preferences: preferences(this.owner),
    });
  }
  async enroll(password: string) {
    const secret = crypto.randomUUID() + crypto.randomUUID();
    const v = await rewrap(this.v, password, secret).catch(() => {
      throw Error("Check your password or passphrase.");
    });
    await invoke("bio_enable", { payload: JSON.stringify({ v, secret }) });
  }
  async changePassword(current: string, next: string, recovery: boolean) {
    const expected = await invoke<string>("profile");
    const v = await rewrap(this.v, current, next, recovery).catch(() => {
      throw Error(
        "Check the current credential and choose a different password of at least 12 characters.",
      );
    });
    const header = JSON.stringify({
      v,
      access: await sealNavigation(this.k, v.id, {
        key: this.dbKey,
      }),
    });
    await invoke("rewrap_profile", { key: this.dbKey, expected, header });
  }
  async backup(reason: string) {
    if (this.demo) throw Error("Demo changes are temporary.");
    return invoke<string>("snapshot", { reason, data: await this.archive() });
  }
  async commit(input: Data, restore = false) {
    if (this.busy) throw Error("A save is in progress. Try again.");
    this.busy = true;
    try {
      const data = dataSchema.parse({
        ...input,
        preferences: restore ? input.preferences : preferences(this.owner),
      });
      if (!this.demo) {
        const archive = await archiveDesktop(this.k, this.v, data);
        await invoke("save_profile", {
          key: this.dbKey,
          generation: this.generation,
          archive,
        });
      }
      this.generation++;
      this.data = data;
      const keep = new Set(data.rows.map((r) => r.tip));
      for (const id of this.cache.keys())
        if (!keep.has(id)) this.cache.delete(id);
      if (restore) restorePrefs(this.owner, data.preferences);
    } finally {
      this.busy = false;
    }
  }
  async restore(data: Data, expected: number) {
    if (expected !== this.generation || this.busy)
      throw Error("The workspace changed. Preview the file again.");
    await this.backup("restore");
    if (expected !== this.generation)
      throw Error("The workspace changed. Preview the file again.");
    await this.commit(data, true);
  }
  private async change(batch: PendingChange[]) {
    const rows = new Map(this.data.rows.map((r) => [r.id, r]));
    if (new Set(batch.map((b) => b.id)).size !== batch.length)
      throw Error("Duplicate record IDs");
    const changed = batch.map(({ id, before, value }) => {
      const old = rows.get(id);
      if (
        old
          ? !before ||
            this.cache.get(old.tip)?.local.operation !== before.local.operation
          : !!before
      )
        throw Error("Record changed or already exists. Reopen it.");
      const next = revise(id, value, ...(old ? [old] : []));
      rows.set(id, next);
      return next;
    });
    await this.commit({ ...this.data, rows: [...rows.values()] });
    return Promise.all(changed.map((row) => this.entry(row)));
  }
  override async save(value: Item | null, entry?: Entry) {
    const [result] = await this.change([
      {
        id: entry?.local.id ?? crypto.randomUUID(),
        value: value?.automated ? { ...value, automated: false } : value,
        before: entry,
      },
    ]);
    return result.local;
  }
  override async insertNew(records: LinkedItem[]) {
    await this.change(records);
  }
  override async apply(changes: PendingChange[], log: LinkedItem) {
    if (!changes.length || changes.length > 50)
      throw Error("Select 1–50 changes.");
    return (await this.change([...changes, log])).slice(0, -1);
  }
}
