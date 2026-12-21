import tailwindcss from "@tailwindcss/vite";
import { defineConfig, type UserConfigFn } from "vite";
import { bundledModules } from "./scripts/bundled-modules-plugin.mts";
import { reactCompiler } from "./scripts/react-compiler-plugin.mts";
import { webviewAlias } from "./scripts/webview-alias.mts";
import { scopedName } from "./design/scripts/cssNames.ts";

// The webview bundle (docs/architecture.md, Bundler): one classic script and one stylesheet per
// view under dist/webview/, React bundled, fonts copied next to them. No inline scripts or
// styles, so the page's strict CSP holds. A classic script cannot be split, so each view is its
// own build (one input, one `<view>.js` and `<view>.css`); `build` runs one config per view and
// only the first empties the folder.
export const webviewConfig = (view: string, entry: string, first: boolean): UserConfigFn =>
  defineConfig(({ mode }) => ({
    // Relative URLs: fonts load next to the stylesheet through the webview URI.
    // Tailwind v4 (tailwind.css, imported first by each page.css) adds its CSS to the one stylesheet of the view.
    plugins: [bundledModules(view), reactCompiler(), tailwindcss()],
    resolve: { alias: webviewAlias },
    base: "./",
    css: { modules: { generateScopedName: scopedName } },
    define: {
      "process.env.NODE_ENV": JSON.stringify(mode === "development" ? "development" : "production"),
    },
    logLevel: "warn",
    build: {
      outDir: "dist/webview",
      emptyOutDir: first,
      target: "es2022",
      chunkSizeWarningLimit: 3000,
      reportCompressedSize: false,
      minify: mode !== "development",
      sourcemap: mode === "development",
      cssCodeSplit: false,
      assetsInlineLimit: 0,
      rolldownOptions: {
        input: { [view]: entry },
        output: {
          format: "iife",
          entryFileNames: "[name].js",
          // One view per build input: its stylesheet is named after it (the shell links <view>.css).
          assetFileNames: (asset) =>
            asset.names.some((n) => n.endsWith(".css")) ? `${view}.css` : "[name][extname]",
        },
        onwarn(warning, warn) {
          if (warning.code !== "MODULE_LEVEL_DIRECTIVE") warn(warning);
        },
      },
    },
  }));

export default webviewConfig("myWork", "src/webview/myWork/main.tsx", true);
