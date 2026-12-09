import { defineConfig } from "vite";
import { scopedName } from "../design/scripts/cssNames.ts";
import { reactCompiler } from "../scripts/react-compiler-plugin.mts";

// What Storybook adds to its own Vite config: the CSS Module names and React Compiler of the
// webview build.
export default defineConfig({
  plugins: [reactCompiler()],
  // Found only once the compiled webview code runs: listed so Vite does not re-optimize and reload
  // the browser tests in the middle of a run.
  optimizeDeps: { include: ["motion/react-sync", "react-compiler-runtime"] },
  css: { modules: { generateScopedName: scopedName } },
});
