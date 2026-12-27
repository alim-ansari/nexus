import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
export default defineConfig({
  testDir: "tests",
  testMatch: "*.spec.ts",
  timeout: 90000,
  expect: { timeout: 12000 },
  use: {
    actionTimeout: 10000,
    baseURL: "http://localhost:5173",
    launchOptions: {
      executablePath: existsSync("/usr/bin/chromium")
        ? "/usr/bin/chromium"
        : undefined,
    },
  },
  webServer: [
    {
      command: "pnpm --filter @nexus/api exec tsx ../../tests/server.ts",
      url: "http://127.0.0.1:3000/api/health",
      timeout: 120000,
    },
    {
      command: "pnpm --filter @nexus/web preview",
      url: "http://localhost:5173",
    },
  ],
});
