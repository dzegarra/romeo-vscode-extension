import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { scopedName } from "./scripts/cssNames.ts";
import { reactCompiler } from "../scripts/react-compiler-plugin.mts";

// The Boards UI bundle: one classic script assigning `window.BoardsUI`, plus its stylesheet.
// React stays outside: the design system and the canvas provide React 18 as the global `React`.
const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [reactCompiler()],
  resolve: {
    alias: [{ find: /^react\/jsx-runtime$/, replacement: here("./bundle/jsx-runtime.ts") }],
  },
  css: { modules: { generateScopedName: scopedName } },
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
  logLevel: "warn",
  build: {
    outDir: here("./out/bundle"),
    emptyOutDir: true,
    target: "es2020",
    minify: true,
    lib: {
      entry: here("./bundle/index.ts"),
      formats: ["iife"],
      name: "BoardsUI",
      fileName: () => "bundle.js",
      cssFileName: "bundle",
    },
    rolldownOptions: {
      external: ["react", "react-dom"],
      output: { globals: { react: "React", "react-dom": "ReactDOM" } },
      // lucide-react marks its modules "use client"; meaningless in a classic script.
      onwarn(warning, warn) {
        if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
      },
    },
  },
});
