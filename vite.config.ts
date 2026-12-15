import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  base: "/tracker/",
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["icon-192.png", "apple-touch-icon.png", "logo.png", "logo-mark.png", "logo-dark.png", "logo-mark-dark.png"],
      workbox: { globPatterns: ["**/*.{js,css,html,png}", "**/*latin-wght-normal*.woff2"], navigateFallback: "/tracker/index.html", navigateFallbackDenylist: [/\/(privacy|terms|about)\.html$/] },
      manifest: {
        id: "/tracker/", name: "G&H Track", short_name: "G&H Track", description: "Private daily tracker",
        start_url: "/tracker/", scope: "/tracker/", display: "standalone", background_color: "#ffffff", theme_color: "#dfe9ef",
        icons: [
          { src: "icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  test: { include: ["test/**/*.test.ts"] },
});
