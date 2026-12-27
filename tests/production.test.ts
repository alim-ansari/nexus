import { expect, it } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
import { authenticatedMongo } from "./mongo";
import { createApp } from "../apps/api/app";
import { createVault } from "../packages/crypto";

it("restricts HTTPS enrollment to one owner and keeps sign-in after closing it", async () => {
  const origin = "https://nexus.example.org";
  const token = () => randomBytes(32).toString("hex");
  const mongoPassword = token(),
    invitation = token();
  const db = await authenticatedMongo(mongoPassword);
  try {
    const uri = db.getUri("nexus");
    const app = await createApp(uri, origin, { mongoPassword, invitation });
    const password = token();
    const choices = await Promise.all(
      [0, 1].map(async () => ({
        email: randomUUID() + "@example.org",
        password,
        vault: (await createVault(token())).vault,
      })),
    );
    let winner = 0;
    try {
      const register = (i: number, code?: string) =>
        app.inject({
          url: "/api/register",
          method: "POST",
          headers: { origin },
          payload: { ...choices[i], invitation: code },
        });
      expect((await app.inject({ url: "/api/health" })).statusCode).toBe(200);
      expect((await register(0)).statusCode).toBe(403);
      expect((await register(0, token())).statusCode).toBe(403);
      const results = await Promise.all([
        register(0, invitation),
        register(1, invitation),
      ]);
      expect(results.filter((r) => r.statusCode === 200)).toHaveLength(1);
      winner = results.findIndex((r) => r.statusCode === 200);
      expect([403, 409]).toContain(results[1 - winner].statusCode);
      expect((await register(1 - winner, invitation)).statusCode).toBe(403);
      expect(results[winner].headers["set-cookie"]).toMatch(
        /^__Host-nexus=.*Secure.*SameSite=Strict/,
      );
    } finally {
      await app.close();
    }
    const closed = await createApp(uri, origin, { mongoPassword });
    try {
      expect(
        (
          await closed.inject({
            method: "POST",
            url: "/api/register",
            headers: { origin },
            payload: { ...choices[1 - winner], invitation },
          })
        ).statusCode,
      ).toBe(403);
      expect(
        (
          await closed.inject({
            method: "POST",
            url: "/api/login",
            headers: { origin },
            payload: { email: choices[winner].email, password },
          })
        ).statusCode,
      ).toBe(200);
    } finally {
      await closed.close();
    }
  } finally {
    await db.stop();
  }
});
