import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { authenticatedMongo } from "./mongo";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../apps/api/app";
import { createVault, encrypt, decrypt, unlock } from "../packages/crypto";
import { account } from "../packages/schemas";

const mongoPassword = randomUUID();
const db = await authenticatedMongo(mongoPassword);
const dir = mkdtempSync(join(tmpdir(), "nexus-restore-"));
const config = join(dir, "tools.yml");
writeFileSync(config, 'password: "' + mongoPassword + '"\n', { mode: 0o600 });
const auth = [
  "--username=nexus",
  "--authenticationDatabase=nexus",
  "--config=" + config,
];
process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
const origin = "http://localhost:5173";
const pass = randomUUID();
const credentials = {
  email: randomUUID() + "@example.org",
  password: randomUUID(),
};
const { vault, key } = await createVault(pass);
const note = {
  schema: 2 as const,
  kind: "note" as const,
  archived: false,
  tags: [],
  remindAt: null,
  title: randomUUID(),
  body: randomUUID(),
  updated: Date.now(),
};
const operation = await encrypt(
  key,
  vault.id,
  randomUUID(),
  randomUUID(),
  1,
  note,
);
const url = "/api/" + vault.id + "/changes";
async function dump() {
  const uri = db.getUri("nexus");
  const app = await createApp(uri, origin, { mongoPassword });
  let cookie: string;
  try {
    const registration = await app.inject({
      method: "POST",
      url: "/api/register",
      headers: { origin },
      payload: { ...credentials, vault },
    });
    assert.equal(registration.statusCode, 200);
    cookie = registration.headers["set-cookie"]!.toString().split(";")[0];
    const saved = await app.inject({
      method: "POST",
      url,
      headers: { origin, cookie },
      payload: operation,
    });
    assert.equal(saved.statusCode, 200);
  } finally {
    await app.close();
  }
  const archive = execFileSync("mongodump", [
    "--uri=" + uri,
    ...auth,
    "--excludeCollection=sessions",
    "--archive",
    "--gzip",
    "--quiet",
  ]);
  return { archive, cookie };
}
const { archive, cookie } = await dump().finally(() => db.stop());
let input = archive;
if (process.env.DRILL_GPG === "1") {
  const gpg = (args: string[], input?: Buffer) =>
    execFileSync("gpg", ["--homedir", dir, "--batch", "--quiet", ...args], {
      input,
    });
  const recipient = "drill@example.org";
  gpg([
    "--pinentry-mode",
    "loopback",
    "--passphrase",
    "",
    "--quick-generate-key",
    recipient,
    "rsa2048",
    "encr",
    "1d",
  ]);
  const encrypted = gpg(["--encrypt", "--recipient", recipient], archive);
  input = gpg(["--decrypt"], encrypted);
  assert.deepEqual(input, archive);
  console.log("Encrypted archive round trip passed.");
}
const target = await authenticatedMongo(mongoPassword);
try {
  const uri = target.getUri("nexus");
  execFileSync(
    "mongorestore",
    [
      "--uri=" + target.getUri(),
      ...auth,
      "--archive",
      "--gzip",
      "--quiet",
      "--nsInclude=nexus.*",
      "--nsExclude=nexus.sessions",
      "--stopOnError",
    ],
    { input },
  );
  const app = await createApp(uri, origin, { mongoPassword });
  try {
    const stale = await app.inject({
      url: url + "?after=0",
      headers: { cookie },
    });
    assert.equal(stale.statusCode, 401);
    const login = await app.inject({
      method: "POST",
      url: "/api/login",
      headers: { origin },
      payload: credentials,
    });
    assert.equal(login.statusCode, 200);
    const restored = account.parse(login.json());
    const valid = login.headers["set-cookie"]!.toString().split(";")[0];
    const response = await app.inject({
      url: url + "?after=0",
      headers: { cookie: valid },
    });
    assert.equal(response.statusCode, 200);
    const rows = response.json();
    assert.equal(rows.length, 1);
    const recovered = await unlock(restored.vault, pass);
    const { cursor, ...record } = rows[0];
    assert.equal(cursor, 1);
    assert.deepEqual(await decrypt(recovered, vault.id, record), note);
    console.log(
      "Host restore verified. Old session rejected and restored note decrypted.",
    );
  } finally {
    await app.close();
  }
} finally {
  await target.stop();
}
