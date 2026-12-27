import { defineConfig } from "vite";
import shared from "./vite.config";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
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
