import { readFileSync } from "node:fs";
import { createApp } from "./app.ts";

function readSecret(path: string | undefined) {
  if (!path) return;
  const value = readFileSync(path, "utf8").trim();
  if (!/^[a-f0-9]{64}$/.test(value)) throw Error("Invalid secret file");
  return value;
}
const origin = process.env.ORIGIN ?? "http://localhost:5173";
const mongoPassword = readSecret(process.env.MONGO_PASSWORD_FILE);
if (process.env.NODE_ENV === "production") {
  if (
    !origin.startsWith("https:") &&
    process.env.ALLOW_LOOPBACK_DEVELOPMENT !== "yes"
  )
    throw Error("Configure an HTTPS origin");
  if (origin.startsWith("https:") && !mongoPassword)
    throw Error("Configure production MongoDB authentication");
}
const app = await createApp(
  process.env.MONGO_URI ?? "mongodb://127.0.0.1:27017/nexus",
  origin,
  { invitation: readSecret(process.env.INVITATION_FILE), mongoPassword },
);
await app.listen({
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? "127.0.0.1",
});
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, async () => {
    await app.close();
  });
