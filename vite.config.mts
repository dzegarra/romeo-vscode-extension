import { builtinModules } from "node:module";
import { defineConfig } from "vitest/config";
import { scopedName } from "./design/scripts/cssNames.ts";

// One config for the extension bundle (vite build) and the tests (vitest).
// The bundle is CommonJS for the Node of VS Code 1.95 (Node 20); `vscode` is
// provided by the host, Node built-ins stay external, every other dependency is bundled.
export default defineConfig(({ mode }) => ({
  build: {
    ssr: "src/extension.ts",
    outDir: "dist",
    emptyOutDir: true,
    target: "node20",
    sourcemap: mode !== "production" ? true : "hidden",
    minify: false,
    rolldownOptions: {
      external: ["vscode", ...builtinModules, /^node:/],
      output: {
        format: "cjs",
        entryFileNames: "extension.js",
      },
    },
  },
  ssr: {
    noExternal: true,
    target: "node",
  },
  css: { modules: { generateScopedName: scopedName } },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "test/**/*.test.ts", "design/**/*.test.ts"],
  },
}));
