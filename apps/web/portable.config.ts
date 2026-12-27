import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import desktop from "./desktop.config";

export default defineConfig({
  ...desktop,
  base: "./",
  build: { ...desktop.build, outDir: "../../dist/portable" },
  plugins: [
    desktop.plugins,
    {
      name: "web-platform",
      transformIndexHtml() {
        return [
          { tag: "meta", attrs: { name: "nexus-platform", content: "web" } },
          {
            tag: "link",
            attrs: { rel: "apple-touch-icon", href: "./icon-192.png" },
          },
          {
            tag: "meta",
            attrs: {
              "http-equiv": "Content-Security-Policy",
              content:
                "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self' blob:; worker-src 'self' blob:; img-src 'self' data: blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'",
            },
          },
        ];
      },
    },
    VitePWA({
      injectRegister: "script",
      registerType: "prompt",
      workbox: {
        clientsClaim: true,
        globPatterns: ["**/*.{js,css,html,png,webp,woff2,wasm,webmanifest}"],
        maximumFileSizeToCacheInBytes: 16000000,
        navigateFallback: "index.html",
      },
      manifest: {
        name: "NEXUS Offline",
        short_name: "NEXUS",
        start_url: "./",
        scope: "./",
        display: "standalone",
        theme_color: "#155e50",
        background_color: "#fafaf7",
        icons: [192, 512].map((n) => ({
          src: "./icon-" + n + ".png",
          sizes: n + "x" + n,
          type: "image/png",
        })),
      },
    }),
  ],
});
