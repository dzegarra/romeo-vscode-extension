import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import { scopedName } from "../design/scripts/cssNames.ts";
import { reactCompiler } from "../scripts/react-compiler-plugin.mts";
import { webviewAlias } from "../scripts/webview-alias.mts";

// What Storybook adds to its own Vite config: the CSS Module names, React Compiler, Tailwind and the
// `@/` alias of the webview build.
export default defineConfig({
  plugins: [reactCompiler(), tailwindcss()],
  resolve: { alias: webviewAlias },
  // Found only once the compiled webview code runs: listed so Vite does not re-optimize and reload
  // the browser tests in the middle of a run.
  optimizeDeps: { include: ["motion/react-sync"] },
  css: { modules: { generateScopedName: scopedName } },
});
