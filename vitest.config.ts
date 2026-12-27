import { createRequire } from "node:module";
import { defineConfig } from "vitest/config";
export default defineConfig({
  resolve: {
    alias: {
      "chrono-node/en": createRequire(
        new URL("./apps/web/package.json", import.meta.url),
      ).resolve("chrono-node/en"),
    },
  },
  test: {
    include: ["tests/*.test.ts"],
    hookTimeout: 120000,
    testTimeout: 30000,
  },
});
