import { beforeAll, afterAll, expect, it } from "vitest";
import { createApp, Changes } from "../apps/api/app";
import {
  createVault,
  unlock,
  encrypt,
  decrypt,
  backup,
  restore,
} from "../packages/crypto";
import { mongo } from "./mongo";
import { randomUUID } from "node:crypto";
const pass = randomUUID(),
  password = randomUUID(),
  email = "test@example.org",
  origin = "http://localhost:5173";
let db: Awaited<ReturnType<typeof mongo>>,
  app: Awaited<ReturnType<typeof createApp>>,
  fresh: Awaited<ReturnType<typeof createVault>>;
beforeAll(async () => {
  db = await mongo();
  app = await createApp(db.getUri(), origin);
  fresh = await createVault(pass);
});
afterAll(async () => {
  await app?.close();
  await db?.stop();
});
const note = {
  schema: 2 as const,
  kind: "note" as const,
  archived: false,
  tags: [],
  remindAt: null,
  title: "Confidential test",
  body: "hidden words",
  updated: Date.now(),
};
it("binds identity, versions and ciphertext and supports independent recovery", async () => {
  const { vault, key, secret } = fresh;
  const data = await encrypt(
    key,
    vault.id,
    randomUUID(),
    randomUUID(),
    1,
    note,
  );
  for (const other of [
    await unlock(vault, pass),
    await unlock(vault, secret, true),
  ])
    expect(await decrypt(other, vault.id, data)).toEqual(note);
  await expect(unlock(vault, "wrong")).rejects.toThrow();
  for (const patch of [
    { id: randomUUID() },
    { revision: 2 },
    { device: randomUUID() },
    { operation: randomUUID() },
    { version: 2 as 1 },
    { nonce: "AAAAAAAAAAAAAAAA" },
  ])
    await expect(
      decrypt(key, vault.id, { ...data, ...patch }),
    ).rejects.toThrow();
});
it("isolates owners, rejects stale writes and revoked sessions and stores only sealed changes", async () => {
  const { vault, key } = fresh;
  const post = (path: string, payload: object, cookie = "", from = origin) =>
    app.inject({
      method: "POST",
      url: "/api/" + path,
      headers: { origin: from, cookie },
      payload,
    });
  const path = vault.id + "/changes";
  const reg = await post("register", { email, password, vault });
  expect(reg.statusCode).toBe(200);
  const cookie = reg.headers["set-cookie"]!.toString().split(";")[0];
  expect(reg.headers["set-cookie"]).toContain("HttpOnly");
  expect(
    (await post("login", { email, password: randomUUID() })).statusCode,
  ).toBe(401);
  const data = await encrypt(
    key,
    vault.id,
    randomUUID(),
    randomUUID(),
    1,
    note,
  );
  expect(
    (await post(path, data, cookie, "https://bad.invalid")).statusCode,
  ).toBe(403);
  expect(
    (await post(path, { ...data, title: "leak" }, cookie)).statusCode,
  ).toBe(400);
  expect((await post(path, data, cookie)).json()).toEqual({ cursor: 1 });
  expect((await post(path, data, cookie)).json()).toEqual({ cursor: 1 });
  const edits = await Promise.all(
    [note, null].map(async (value) =>
      post(
        path,
        await encrypt(key, vault.id, data.id, data.device, 2, value),
        cookie,
      ),
    ),
  );
  expect(edits.map((e) => e.statusCode).sort()).toEqual([200, 409]);
  const rows = await Changes.find().lean();
  expect(rows).toHaveLength(2);
  expect(JSON.stringify(rows)).not.toContain(note.title);
  const other = await post("register", {
    email: "other@example.org",
    password,
    vault: (await createVault(pass)).vault,
  });
  const alien = other.headers["set-cookie"]!.toString().split(";")[0];
  expect((await post(path, data, alien)).statusCode).toBe(403);
  const get = (cookie: string) =>
    app.inject({ url: "/api/" + path + "?after=1", headers: { cookie } });
  expect((await get(alien)).statusCode).toBe(403);
  expect((await get(cookie)).json()).toHaveLength(1);
  const next = randomUUID();
  expect(
    (await post("password", { current: password, next }, cookie)).statusCode,
  ).toBe(200);
  expect((await get(cookie)).statusCode).toBe(401);
  const signed = await post("login", { email, password: next });
  expect(signed.json().vault).toEqual(vault);
  const token = signed.headers["set-cookie"]!.toString().split(";")[0];
  await post("logout", {}, token);
  expect((await get(token)).statusCode).toBe(401);
});
it("recovers a sealed backup independently and detects tampering", async () => {
  const archive = await backup(fresh.key, fresh.vault, [note]);
  expect(archive).not.toContain(note.title);
  expect(await restore(archive, fresh.secret, true)).toEqual([note]);
  expect(await restore(archive, pass)).toEqual([note]);
  const changed = JSON.parse(archive);
  changed.nonce = "AAAAAAAAAAAAAAAA";
  await expect(restore(JSON.stringify(changed), pass)).rejects.toThrow();
});

it("rejects revoked sessions and repeated authenticator codes", async () => {
  const { createRequire } = await import("node:module");
  const { TOTP } = createRequire(
    new URL("../apps/api/package.json", import.meta.url),
  )("otpauth");
  const email = randomUUID() + "@example.org",
    password = randomUUID();
  const { vault } = await createVault(randomUUID());
  const post = (path: string, payload: object, cookie = "") =>
    app.inject({
      method: "POST",
      url: "/api/" + path,
      headers: { cookie, origin },
      payload,
    });
  const session = (token: string) =>
    app.inject({ url: "/api/sessions", headers: { cookie: token } });
  const first = await post("register", { email, password, vault });
  const cookie = first.headers["set-cookie"]!.toString().split(";")[0];
  const second = await post("login", { email, password });
  const other = second.headers["set-cookie"]!.toString().split(";")[0];
  const rows = (await session(cookie)).json().sessions;
  expect(rows.length).toBe(2);
  const id = rows.find((r: { current: boolean }) => !r.current).id;
  expect((await post("revoke", { id }, cookie)).statusCode).toBe(204);
  expect((await session(other)).statusCode).toBe(401);
  expect(
    (await post("delete-account?owner=" + randomUUID(), { password }, cookie))
      .statusCode,
  ).toBe(403);
  const { secret } = (await post("factor-secret", {}, cookie)).json();
  const otp = new TOTP({ secret });
  const code = otp.generate({ timestamp: Date.now() - 30000 });
  const enabled = await post("factor", { password, secret, code }, cookie);
  expect(enabled.statusCode).toBe(200);
  expect((await session(cookie)).statusCode).toBe(401);
  expect((await post("login", { email, password })).statusCode).toBe(401);
  expect((await post("login", { email, password, code })).statusCode).toBe(401);
  expect(
    (await post("login", { email, password, code: otp.generate() })).statusCode,
  ).toBe(200);
});

it("accepts only one of two competing password changes", async () => {
  const email = randomUUID() + "@example.org";
  const password = randomUUID();
  const { vault } = await createVault(randomUUID());
  const registration = await app.inject({
    method: "POST",
    url: "/api/register",
    headers: { origin },
    payload: { email, password, vault },
  });
  const cookie = registration.headers["set-cookie"]!.toString().split(";")[0];
  const passwords = [randomUUID(), randomUUID()];
  const results = await Promise.all(
    passwords.map((next) =>
      app.inject({
        method: "POST",
        url: "/api/password",
        headers: { origin, cookie },
        payload: { current: password, next },
      }),
    ),
  );
  expect(results.filter((r) => r.statusCode === 200)).toHaveLength(1);
  const winner = results.findIndex((r) => r.statusCode === 200);
  const login = await app.inject({
    method: "POST",
    url: "/api/login",
    headers: { origin },
    payload: { email, password: passwords[winner] },
  });
  expect(login.statusCode).toBe(200);
});
