import { svgSprite } from "@mcansh/vite-plugin-svg-sprite";
import { remix } from "pitlane/vite-plugin-remix";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [svgSprite(), remix({ server: false })],
  server: {
    port: 3001,
    // nginx in the full image does the same split: Better Auth keeps its
    // /api/auth prefix, every other /api route loses it.
    proxy: {
      "/api/auth": "http://127.0.0.1:3000",
      "/api": { target: "http://127.0.0.1:3000", rewrite: (p) => p.replace(/^\/api/, "") },
    },
  },
});
