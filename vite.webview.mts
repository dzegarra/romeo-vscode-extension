import { defineConfig } from "vite";
import { scopedName } from "./design/scripts/cssNames.ts";

// The webview bundle (docs/architecture.md, Bundler): one classic script and one stylesheet per
// view under dist/webview/, React bundled, fonts copied next to them. No inline scripts or
// styles, so the page's strict CSP holds.
export default defineConfig(({ mode }) => ({
  // Relative URLs: fonts load next to the stylesheet through the webview URI.
  base: "./",
  css: { modules: { generateScopedName: scopedName } },
  define: {
    "process.env.NODE_ENV": JSON.stringify(mode === "development" ? "development" : "production"),
  },
  logLevel: "warn",
  build: {
    outDir: "dist/webview",
    emptyOutDir: true,
    target: "es2022",
    minify: mode !== "development",
    sourcemap: mode === "development",
    cssCodeSplit: false,
    assetsInlineLimit: 0,
    rolldownOptions: {
      input: { myWork: "src/webview/myWork/main.tsx" },
      output: {
        format: "iife",
        entryFileNames: "[name].js",
        // One view per build input: its stylesheet is named after it (the shell links myWork.css).
        assetFileNames: (asset) =>
          asset.names.some((n) => n.endsWith(".css")) ? "myWork.css" : "[name][extname]",
      },
      onwarn(warning, warn) {
        if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
      },
    },
  },
}));
