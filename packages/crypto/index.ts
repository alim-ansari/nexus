import {
  item,
  payload,
  archive,
  items,
  linkedItems,
  type LinkedItem,
  oldNotes,
  op,
  vault,
  type Vault,
  type Operation,
  type Item,
} from "../schemas/index.ts";
const utf8 = new TextEncoder();
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
function encode(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
const decode = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const key = (bytes: Uint8Array) =>
  crypto.subtle.importKey("raw", new Uint8Array(bytes), "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
async function derive(password: string, salt: string) {
  const { argon2id } = await import("hash-wasm");
  return key(
    await argon2id({
      password,
      salt: decode(salt),
      memorySize: 65536,
      iterations: 3,
      parallelism: 1,
      hashLength: 32,
      outputType: "binary",
    }),
  );
}
function algorithm(nonce: string, aad: unknown[]) {
  return {
    name: "AES-GCM",
    iv: decode(nonce),
    additionalData: utf8.encode(JSON.stringify(["NEXUS", 1, ...aad])),
  };
}
async function seal(k: CryptoKey, bytes: Uint8Array, aad: unknown[]) {
  const nonce = encode(random(12));
  const encrypted = await crypto.subtle.encrypt(
    algorithm(nonce, aad),
    k,
    new Uint8Array(bytes),
  );
  return { nonce, ciphertext: encode(new Uint8Array(encrypted)) };
}
async function open(k: CryptoKey, box: Vault["password"], aad: unknown[]) {
  return new Uint8Array(
    await crypto.subtle.decrypt(
      algorithm(box.nonce, aad),
      k,
      decode(box.ciphertext),
    ),
  );
}
export async function createVault(pass: string) {
  if (pass.length < 12) throw Error("Choose a longer passphrase.");
  const raw = random(32),
    secret = random(32),
    id = crypto.randomUUID(),
    salt = encode(random(16));
  const password = await seal(await derive(pass, salt), raw, [id, "password"]);
  const recovery = await seal(await key(secret), raw, [id, "recovery"]);
  return {
    vault: vault.parse({ version: 1, id, salt, password, recovery }),
    secret: encode(secret),
    key: await key(raw),
  };
}
export async function unlock(input: Vault, pass: string, recover = false) {
  const v = vault.parse(input),
    mode = recover ? "recovery" : "password";
  const wrapping = recover
    ? await key(decode(pass.trim()))
    : await derive(pass, v.salt);
  return key(await open(wrapping, v[mode], [v.id, mode]));
}
function binding(
  owner: string,
  o: Pick<Operation, "id" | "revision" | "device" | "operation">,
) {
  return [owner, "record", o.id, o.revision, o.device, o.operation];
}
export async function encrypt(
  k: CryptoKey,
  owner: string,
  id: string,
  device: string,
  revision: number,
  value: Item | null,
) {
  const meta = {
    id,
    device,
    revision,
    operation: crypto.randomUUID(),
    version: 1,
  };
  return op.parse({
    ...meta,
    ...(await seal(
      k,
      utf8.encode(JSON.stringify(item.nullable().parse(value))),
      binding(owner, meta),
    )),
  });
}
export async function decrypt(k: CryptoKey, owner: string, input: Operation) {
  const o = op.parse(input);
  return payload.parse(
    JSON.parse(new TextDecoder().decode(await open(k, o, binding(owner, o)))),
  );
}

export async function backup(k: CryptoKey, v: Vault, records: Item[]) {
  return backupWorkspace(
    k,
    v,
    records.map((value) => ({ id: crypto.randomUUID(), value })),
  );
}
export async function backupWorkspace(
  k: CryptoKey,
  v: Vault,
  records: LinkedItem[],
) {
  const payload = utf8.encode(JSON.stringify(linkedItems.parse(records)));
  if (payload.byteLength > 24000000)
    throw Error("Backup exceeds the 24 MB workspace limit.");
  const box = await seal(k, payload, ["backup", "nexus-workspace-3", v]);
  return JSON.stringify({ format: "nexus-workspace-3", vault: v, ...box });
}
export async function restore(json: string, pass: string, recover = false) {
  return (await restoreWorkspace(json, pass, recover)).map((row) => row.value);
}
export async function restoreWorkspace(
  json: string,
  pass: string,
  recover = false,
): Promise<LinkedItem[]> {
  const data = archive.parse(JSON.parse(json));
  const k = await unlock(data.vault, pass, recover);
  const legacy = data.format === "nexus-notes-1";
  const plain = await open(
    k,
    data,
    legacy ? ["backup", data.vault] : ["backup", data.format, data.vault],
  );
  const parsed = JSON.parse(new TextDecoder().decode(plain));
  if (data.format === "nexus-workspace-3") return linkedItems.parse(parsed);
  return (legacy ? oldNotes : items)
    .parse(parsed)
    .map((value) => ({ id: crypto.randomUUID(), value }));
}

type Journal = Extract<Item, { kind: "journal" }>;
// A locked journal uses a separate passphrase even inside an unlocked workspace.
export async function sealJournal(
  value: Journal,
  passphrase: string,
): Promise<Journal> {
  if (passphrase.length < 12 || value.privateBox)
    throw Error("Use a separate passphrase of at least 12 characters.");
  const salt = encode(random(16));
  const bytes = utf8.encode(JSON.stringify(item.parse(value)));
  if (bytes.length > 200000)
    throw Error("This entry is too large. Shorten the text before saving.");
  const encrypted = await seal(await derive(passphrase, salt), bytes, [
    "journal",
    value.date,
    salt,
  ]);
  return {
    schema: 2,
    kind: "journal",
    title: "Locked entry",
    date: value.date,
    updated: value.updated,
    body: "",
    mood: "",
    prompt: "",
    tags: [],
    remindAt: null,
    archived: value.archived,
    privateBox: { version: 1, salt, ...encrypted },
  };
}
export async function openJournal(
  outer: Journal,
  passphrase: string,
): Promise<Journal> {
  const box = outer.privateBox;
  if (!box) throw Error("This journal has no separate lock.");
  const bytes = await open(await derive(passphrase, box.salt), box, [
    "journal",
    outer.date,
    box.salt,
  ]);
  const inner = item.parse(JSON.parse(new TextDecoder().decode(bytes)));
  if (inner.kind !== "journal" || inner.privateBox || inner.date !== outer.date)
    throw Error("Invalid journal entry.");
  return { ...inner, archived: outer.archived };
}

export function sealNavigation(k: CryptoKey, owner: string, value: unknown) {
  return seal(k, utf8.encode(JSON.stringify(value)), [owner, "navigation"]);
}
export async function readNavigation(
  k: CryptoKey,
  owner: string,
  encoded: string,
): Promise<unknown> {
  return JSON.parse(
    new TextDecoder().decode(
      await open(k, JSON.parse(encoded), [owner, "navigation"]),
    ),
  );
}

// Rewrap the same vault key without rewriting any data or changing recovery material.
export async function rewrap(
  input: Vault,
  current: string,
  next: string,
  recover = false,
) {
  const v = vault.parse(input),
    mode = recover ? "recovery" : "password";
  if (next.length < 12 || next.length > 128 || current === next)
    throw Error("Choose a new passphrase of 12–128 characters.");
  const k = recover
    ? await key(decode(current.trim()))
    : await derive(current, v.salt);
  const raw = await open(k, v[mode], [v.id, mode]);
  try {
    const salt = encode(random(16));
    const password = await seal(await derive(next, salt), raw, [
      v.id,
      "password",
    ]);
    return vault.parse({ ...v, salt, password });
  } finally {
    raw.fill(0);
  }
}

// Portable desktop archives authenticate the format and both wrapped keys.
const desktopFormat = "nexus-offline-1";
export async function archiveDesktop(k: CryptoKey, v: Vault, value: unknown) {
  const bytes = utf8.encode(JSON.stringify(value));
  if (bytes.length > 64000000)
    throw Error("Workspace exceeds the 64 MB portable file limit.");
  return JSON.stringify({
    format: desktopFormat,
    vault: v,
    ...(await seal(k, bytes, ["desktop", desktopFormat, v])),
  });
}
export async function openDesktop(
  k: CryptoKey,
  v: Vault,
  json: string,
): Promise<unknown> {
  const data = JSON.parse(json);
  if (data.format !== desktopFormat || data.vault.id !== v.id)
    throw Error("Not a NEXUS desktop archive.");
  const header = vault.parse(data.vault);
  return JSON.parse(
    new TextDecoder().decode(
      await open(k, data, ["desktop", desktopFormat, header]),
    ),
  );
}
