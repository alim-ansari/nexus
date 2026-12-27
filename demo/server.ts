import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, extname } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import { mongo } from "../tests/mongo";
import { createApp } from "../apps/api/app";
import { createVault, encrypt } from "../packages/crypto";
import { workspace } from "./workspace";

const port = 5180;
const host = "127.0.0.1";
const origin = "http://" + host + ":" + port;
const dist = fileURLToPath(new URL("../apps/web/dist/", import.meta.url));
const files = new Map(
  readdirSync(dist, { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile())
    .map((f) => {
      const path = join(f.parentPath, f.name);
      return [path.slice(dist.length - 1).replaceAll("\\", "/"), path];
    }),
);
const types: Record<string, string> = {
  ".css": "text/css",
  ".js": "application/javascript",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".wasm": "application/wasm",
  ".png": "image/png",
};
const html = readFileSync(join(dist, "index.html"), "utf8");
const bundle = html.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
if (!bundle) throw Error("Build the web app first.");
const index = html
  .replace(bundle, "/demo.js")
  .replace(/<link rel="manifest".*?<\/script>/, "")
  .replace("Private workspace", "Demo")
  .replace("</head>", '<link rel="stylesheet" href="/demo.css"></head>');
const rows = workspace();
const password = randomUUID(),
  pass = randomUUID();
const email = "samira@example.org";
const { vault, key } = await createVault(pass);
const device = randomUUID();
// No environment variables or production database connections are used here.
const db = await mongo();
async function start() {
  const invitation = randomBytes(32).toString("hex");
  const app = await createApp(db.getUri("nexus_demo"), origin, { invitation });
  app.addHook("onRequest", async (req, reply) => {
    if (req.headers.host !== new URL(origin).host)
      return reply.code(403).send();
  });
  app.addHook("onSend", async (_req, reply, body) => {
    reply.header(
      "Content-Security-Policy",
      "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; style-src 'self' 'sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU='; connect-src 'self' ws://127.0.0.1:5180; object-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    );
    return body;
  });
  app.get("/", async (_, r) => r.type("text/html").send(index));
  app.get("/demo.js", async (_, r) =>
    r
      .type("application/javascript")
      .send(
        "const demo=" +
          JSON.stringify({ email, password, pass, bundle, owner: vault.id }) +
          ";\n" +
          readFileSync(new URL("./launch.js", import.meta.url), "utf8"),
      ),
  );
  app.get("/demo.css", async (_, r) =>
    r
      .type("text/css")
      .send(readFileSync(new URL("./demo.css", import.meta.url))),
  );
  app.get("/*", async (req, r) => {
    const path = files.get(req.url.split("?")[0]);
    if (
      !path ||
      !types[extname(path)] ||
      (!req.url.startsWith("/assets/") &&
        !path.endsWith(".png") &&
        !path.endsWith(".webp"))
    )
      return r.code(404).send();
    return r.type(types[extname(path)]).send(readFileSync(path));
  });
  const headers = { origin, host: new URL(origin).host };
  const sign = await app.inject({
    method: "POST",
    url: "/api/register",
    headers,
    payload: { email, password, vault, invitation },
  });
  if (sign.statusCode !== 200) throw Error("Cannot create demo account");
  const cookie = sign.headers["set-cookie"]!.toString().split(";")[0];
  for (const { id, value } of rows) {
    const payload = await encrypt(key, vault.id, id, device, 1, value);
    const saved = await app.inject({
      method: "POST",
      url: "/api/" + vault.id + "/changes",
      headers: { ...headers, cookie },
      payload,
    });
    if (saved.statusCode !== 200)
      throw Error("Could not save demo " + value.kind);
  }
  await app.listen({ host, port });
  console.log(
    "NEXUS demo ready at " +
      origin +
      " • " +
      rows.length +
      " fictional records. Restart to reset.",
  );
  for (const signal of ["SIGTERM", "SIGINT"] as const)
    process.once(signal, async () => {
      await app.close();
      await db.stop();
    });
}
try {
  await start();
} catch (error) {
  await db.stop();
  console.error(error instanceof Error ? error.message : "Demo failed");
  process.exit(1);
}
