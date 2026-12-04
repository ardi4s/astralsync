import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "src",
      filename: "sw.ts",
      // The manifest stays in public/ so share_target is served byte for byte.
      manifest: false,
      injectRegister: false,
      injectManifest: {
        globPatterns: ["assets/**/*.{js,css,woff2,woff}", "offline.html", "favicon.png", "logo-b.png", "logo-w.png", "icons/*.png"],
      },
    }),
  ],
  server: {
    port: 4321,
    proxy: {
      "/api": "http://localhost:8080",
    },
  },
  build: {
    outDir: "dist",
  },
});
