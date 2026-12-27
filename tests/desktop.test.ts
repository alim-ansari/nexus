import { it, expect } from "vitest";
import {
  createVault,
  archiveDesktop,
  unlock,
  openDesktop,
} from "../packages/crypto";
import { create } from "../apps/web/src/productivity/engine";
import { revise, preview, resolve, subset } from "../apps/web/offline/history";
import { inspectFile } from "../apps/web/offline/local";
import { workspace } from "../demo/workspace";
import { dataSchema } from "../packages/schemas/desktop";

it("authenticates encrypted desktop exports, original name, password and recovery", async () => {
  const pass = crypto.randomUUID(),
    name = "Samira 🌻";
  const { key, vault, secret } = await createVault(pass);
  const raw = workspace();
  const data = dataSchema.parse({
    name,
    preferences: { theme: "dark" },
    layout: null,
    rows: raw.map((r) => revise(r.id, r.value)),
  });
  const { name: label, ...legacy } = data;
  expect(dataSchema.parse({ ...legacy, email: "old@example.org" }).name).toBe(
    "old@example.org",
  );
  expect(dataSchema.safeParse({ ...legacy, name: "  " }).success).toBe(false);
  expect(label).toEqual(name);
  const json = await archiveDesktop(key, vault, data);
  expect(json).not.toContain(name);
  expect(json).not.toContain("Workshop field guide");
  const read = (who: string, credential: string, recover = false) =>
    inspectFile(new File([json], "vault.nexus"), who, credential, recover);
  await expect(read("other profile", pass)).rejects.toThrow();
  await expect(read(name, crypto.randomUUID())).rejects.toThrow();
  expect((await read(name.toUpperCase(), pass)).data).toEqual(data);
  expect((await read(name, secret, true)).data).toEqual(data);
  const tampered = JSON.parse(json);
  tampered.ciphertext =
    (tampered.ciphertext[0] === "a" ? "b" : "a") + tampered.ciphertext.slice(1);
  await expect(
    openDesktop(await unlock(vault, pass), vault, JSON.stringify(tampered)),
  ).rejects.toThrow();
});
it("uses ancestry for offline edits, preserves both versions and skips repeated imports", () => {
  const id = crypto.randomUUID();
  const note = create("note", "Original");
  const root = revise(id, note);
  const a = revise(id, { ...note, body: "From A" }, root);
  const b = revise(id, { ...note, body: "From B" }, root);
  expect(preview([root], [b]).updated).toBe(1);
  expect(preview([a], [root]).skipped).toBe(1);
  const plan = preview([a], [b]);
  expect(() => resolve([a], plan)).toThrow();
  plan.conflicts[0].choice = "both";
  const merged = resolve([a], plan);
  expect(merged.map((r) => r.value?.body)).toEqual(["From A", "From B"]);
  expect(preview(merged, [b]).skipped).toBe(1);
  const deleted = revise(id, null, root);
  const removal = preview([a], [deleted]);
  expect(removal.conflicts).toHaveLength(1);
  removal.conflicts[0].choice = "incoming";
  expect(resolve([a], removal)[0].value).toBeNull();
});
it("flags a possible duplicate payment and restores linked dependencies once", () => {
  const data = workspace().map((r) => revise(r.id, r.value));
  const pay = data.find(
    (r) => r.value?.kind === "finance" && r.value.detail.type === "Transaction",
  )!;
  const copy = revise(crypto.randomUUID(), pay.value);
  const plan = preview([pay], [copy]);
  expect(plan.conflicts[0].duplicate).toEqual(pay);
  plan.conflicts[0].choice = "local";
  const result = resolve([pay], plan);
  expect(result.filter((r) => r.value)).toHaveLength(1);
  expect(preview(result, [copy]).skipped).toBe(1);
  const selection = subset(data, new Set([pay.id]));
  expect(
    selection.some(
      (r) => r.value?.kind === "finance" && r.value.detail.type === "Account",
    ),
  ).toBe(true);
  expect(selection.some((r) => r.value?.kind === "book")).toBe(false);
});
