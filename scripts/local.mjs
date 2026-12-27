// Development only. Keep MongoDB on loopback and preserve the data directory.
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { spawn } from "node:child_process";
import { MongoMemoryServer } from "mongodb-memory-server-core";
const dbPath = resolve(".local/mongodb");
await mkdir(dbPath, { recursive: true, mode: 0o700 });
const database = await MongoMemoryServer.create({
  binary: { version: "8.0.40" },
  instance: { dbPath, ip: "127.0.0.1", storageEngine: "wiredTiger" },
});
const dev = spawn("turbo", ["dev"], {
  stdio: "inherit",
  detached: true,
  env: {
    ...process.env,
    TURBO_TELEMETRY_DISABLED: "1",
    MONGO_URI: database.getUri("nexus"),
  },
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    if (dev.pid && dev.exitCode === null) process.kill(-dev.pid, signal);
  });
dev.on("exit", async (code) => {
  await database.stop({ doCleanup: false, force: false });
  process.exitCode = code ?? 0;
});
