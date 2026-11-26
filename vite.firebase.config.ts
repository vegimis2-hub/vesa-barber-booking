import { renameSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import tsconfigPaths from "vite-tsconfig-paths";

function renameFirebaseHtmlPlugin(): Plugin {
  return {
    name: "rename-firebase-html",
    closeBundle() {
      const from = resolve(__dirname, "dist-firebase/firebase.html");
      const to = resolve(__dirname, "dist-firebase/index.html");
      if (existsSync(from)) {
        renameSync(from, to);
      }
    },
  };
}

export default defineConfig({
  plugins: [
    tsconfigPaths(),
    tanstackRouter({ autoCodeSplitting: true }),
    tailwindcss(),
    viteReact(),
    renameFirebaseHtmlPlugin(),
  ],
  build: {
    outDir: "dist-firebase",
    emptyOutDir: true,
    rollupOptions: {
      input: resolve(__dirname, "firebase.html"),
    },
  },
});