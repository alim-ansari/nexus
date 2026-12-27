import { mongo } from "./mongo";
import { createApp } from "../apps/api/app";
const db = await mongo();
const app = await createApp(db.getUri(), "http://localhost:5173");
await app.listen({ host: "127.0.0.1", port: 3000 });
process.on("SIGTERM", async () => {
  await app.close();
  await db.stop();
  process.exit();
});
