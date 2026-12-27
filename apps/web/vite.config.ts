import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";
const proxy = {
  "/api": "http://127.0.0.1:3000",
  "/socket.io": { target: "http://127.0.0.1:3000", ws: true },
};
export default defineConfig({
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/zod/")) return "validation";
          if (id.includes("/node_modules/prosemirror-")) return "prosemirror";
        },
      },
    },
  },
  optimizeDeps: {
    include: [
      "@tiptap/react",
      "@tiptap/starter-kit",
      "@tiptap/extension-task-list",
      "@tiptap/extension-task-item",
      "@tiptap/extension-table",
      "@tiptap/markdown",
      "@fullcalendar/react",
      "@fullcalendar/daygrid",
      "@fullcalendar/timegrid",
      "@fullcalendar/interaction",
      "@fullcalendar/list",
      "@fullcalendar/multimonth",
      "ical.js",
    ],
  },
  resolve: {
    alias: {
      "chrono-node/en": fileURLToPath(import.meta.resolve("chrono-node/en")),
    },
  },
  server: { proxy, strictPort: true },
  preview: { proxy, port: 5173, strictPort: true },
  plugins: [
    react(),
    tailwind(),
    VitePWA({
      registerType: "autoUpdate",
      workbox: {
        globPatterns: ["**/*.{js,css,html,woff2,png,webp}"],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/wllama-[^/]+\.wasm$/,
            handler: "CacheFirst",
            options: {
              cacheName: "model-engine",
              expiration: { maxEntries: 1 },
            },
          },
        ],
        navigateFallbackDenylist: [/^\/api/, /^\/socket.io/],
      },
      manifest: {
        name: "NEXUS Private Workspace",
        short_name: "NEXUS",
        theme_color: "#155e50",
        background_color: "#fafaf7",
        display: "standalone",
        icons: [192, 512].map((n) => ({
          src: "/icon-" + n + ".png",
          sizes: n + "x" + n,
          type: "image/png",
        })),
      },
    }),
  ],
});
