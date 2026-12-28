import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import shared from "./vite.config";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
const version = /^version\s*=\s*"(\d+\.\d+\.\d+)"/m.exec(
  readFileSync(new URL("../../desktop/Cargo.toml", import.meta.url), "utf8"),
)?.[1];
if (!version) throw Error("Missing desktop version");
export default defineConfig({
  define: { __NEXUS_VERSION__: JSON.stringify(version) },
  resolve: shared.resolve,
  build: {
    ...shared.build,
    target: "safari17",
    outDir: "../../desktop/dist",
    emptyOutDir: true,
  },
  plugins: [
    react(),
    tailwind(),
    {
      name: "standalone",
      transformIndexHtml: {
        order: "pre",
        handler: (html) =>
          html
            .replace("/src/main.tsx", "/offline/main.tsx")
            .replace("Private workspace", "Offline workspace"),
      },
    },
  ],
});
